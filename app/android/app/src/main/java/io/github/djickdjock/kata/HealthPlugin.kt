package io.github.djickdjock.kata

import android.content.Intent
import android.os.Build
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.contracts.ExerciseRouteRequestContract
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ElevationGainedRecord
import androidx.health.connect.client.records.ExerciseRoute
import androidx.health.connect.client.records.ExerciseRouteResult
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SpeedRecord
import androidx.health.connect.client.records.StepsCadenceRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.Instant
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Reads workouts from Health Connect for src/health. Read only, and nothing it reads (values, positions) is logged. */
@CapacitorPlugin(name = "KataHealth")
class HealthPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private val permissions = mapOf(
        "exercise" to HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        "distance" to HealthPermission.getReadPermission(DistanceRecord::class),
        "activeCalories" to HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        "totalCalories" to HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
        "heartRate" to HealthPermission.getReadPermission(HeartRateRecord::class),
        "speed" to HealthPermission.getReadPermission(SpeedRecord::class),
        "steps" to HealthPermission.getReadPermission(StepsRecord::class),
        "cadence" to HealthPermission.getReadPermission(StepsCadenceRecord::class),
        "elevation" to HealthPermission.getReadPermission(ElevationGainedRecord::class),
    )

    /**
     * Not in the request above: Health Connect only gives this one in its settings (exercise routes,
     * "Always allow") or through the per-workout dialog of requestRoute. connect-client 1.1.0 has no constant for it.
     */
    private val routePermission = "android.permission.health.READ_EXERCISE_ROUTES"

    private val client by lazy { HealthConnectClient.getOrCreate(context) }

    override fun handleOnDestroy() = scope.cancel()

    /** Runs the block and turns failures into a code the app understands: DENIED, BUSY or FAILED. */
    private fun run(call: PluginCall, block: suspend () -> JSObject) {
        scope.launch {
            try {
                call.resolve(block())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val text = e.message.orEmpty().lowercase()
                val code = when {
                    e is SecurityException -> "DENIED"
                    "rate limit" in text || "quota" in text -> "BUSY"
                    else -> "FAILED"
                }
                // The type only: a message could quote a value.
                call.reject(e.javaClass.simpleName, code)
            }
        }
    }

    private suspend fun granted(): Set<String> {
        val held = client.permissionController.getGrantedPermissions()
        val route = if (routePermission in held) setOf("route") else emptySet()
        return permissions.filterValues { it in held }.keys + route
    }

    private suspend fun statusObject(): JSObject {
        val availability = when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
            else -> "unavailable"
        }
        val access = if (availability == "available") granted() else emptySet()
        return JSObject().put("availability", availability).put("granted", JSArray(access))
    }

    @PluginMethod
    fun status(call: PluginCall) = run(call) { statusObject() }

    @PluginMethod
    fun requestAccess(call: PluginCall) {
        val intent = PermissionController.createRequestPermissionResultContract().createIntent(context, permissions.values.toSet())
        startActivityForResult(call, intent, "accessAnswered")
    }

    /** The app's own label ("Kata", or "Kata test" in debug builds), as Health Connect lists it. */
    @PluginMethod
    fun appName(call: PluginCall) {
        val label = context.applicationInfo.loadLabel(context.packageManager).toString()
        call.resolve(JSObject().put("name", label))
    }

    /** Whatever the user chose, the answer is the status afterwards: no error when nothing changed, the app decides. */
    @ActivityCallback
    private fun accessAnswered(call: PluginCall?, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
        if (call != null) run(call) { statusObject() }
    }

    /** Android ignores a request after two refusals; this opens the screen where access can still be given. */
    @PluginMethod
    fun openAccessSettings(call: PluginCall) {
        val own = Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS").putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)
        val candidates = listOfNotNull(
            own.takeIf { Build.VERSION.SDK_INT >= 34 }, // Kata's own page; some phones keep it to system apps
            Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS),
        )
        for (intent in candidates) {
            try {
                activity.startActivity(intent)
                return call.resolve()
            } catch (e: Exception) {
                continue
            }
        }
        call.reject("NoScreen", "FAILED")
    }

    private fun labelOf(pkg: String): String = try {
        val pm = context.packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
        pkg
    }

    private suspend fun <T : Record> readAll(type: KClass<T>, range: TimeRangeFilter, origin: Set<DataOrigin>): List<T> {
        val found = mutableListOf<T>()
        var page: String? = null
        do {
            val response = client.readRecords(ReadRecordsRequest(type, range, origin, pageToken = page))
            found += response.records
            page = response.pageToken
        } while (!page.isNullOrEmpty())
        return found
    }

    private fun <T> spans(records: List<T>, parts: (T) -> Triple<Instant, Instant, Double>): JSArray = JSArray(
        records.map(parts).map { (from, to, value) ->
            JSObject().put("from", from.toEpochMilli()).put("to", to.toEpochMilli()).put("value", value)
        },
    )

    private fun time(call: PluginCall, name: String): Instant =
        Instant.ofEpochMilli(requireNotNull(call.data.optLong(name, -1).takeIf { it >= 0 }) { name })

    /** Workouts without their measures, and every app that wrote one: { from, to, source? }. */
    @PluginMethod
    fun listWorkouts(call: PluginCall) = run(call) {
        val source = call.getString("source")
        val origin = if (source == null) emptySet() else setOf(DataOrigin(source))
        val list = readAll(ExerciseSessionRecord::class, TimeRangeFilter.between(time(call, "from"), time(call, "to")), origin)
        val workouts = list.map { s ->
            JSObject()
                .put("id", s.metadata.id)
                .put("sourceApp", s.metadata.dataOrigin.packageName)
                .put("exerciseType", exerciseTypeName(s.exerciseType))
                .put("title", s.title)
                .put("startedAt", s.startTime.toEpochMilli())
                .put("endedAt", s.endTime.toEpochMilli())
                .put("modifiedAt", s.metadata.lastModifiedTime.toEpochMilli())
        }
        val sources = list.map { it.metadata.dataOrigin.packageName }.distinct()
            .map { JSObject().put("app", it).put("label", labelOf(it)) }
        JSObject().put("workouts", JSArray(workouts)).put("sources", JSArray(sources))
    }

    private fun points(route: ExerciseRoute): JSArray = JSArray(
        route.route.map { p ->
            val o = JSObject().put("at", p.time.toEpochMilli()).put("lat", p.latitude).put("lon", p.longitude)
            p.altitude?.let { o.put("alt", it.inMeters) }
            p.horizontalAccuracy?.let { o.put("acc", it.inMeters) }
            o
        },
    )

    /**
     * The route of one workout: { state: 'data', points }, 'consent' when Health Connect has one that Kata may
     * not read yet, or 'none' (no GPS fix, the workout is gone, or it could not be read). Never fails the read.
     */
    private suspend fun routeOf(id: String): JSObject = try {
        when (val r = client.readRecord(ExerciseSessionRecord::class, id).record.exerciseRouteResult) {
            is ExerciseRouteResult.Data -> JSObject().put("state", "data").put("points", points(r.exerciseRoute))
            is ExerciseRouteResult.ConsentRequired -> JSObject().put("state", "consent")
            else -> JSObject().put("state", "none")
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        JSObject().put("state", "none")
    }

    /**
     * Measures written by one app during a workout: { from, to, source, id? }. With the workout's id, its route
     * too. What is missing or not allowed is left out.
     */
    @PluginMethod
    fun readMeasures(call: PluginCall) = run(call) {
        val range = TimeRangeFilter.between(time(call, "from"), time(call, "to"))
        val origin = setOf(DataOrigin(requireNotNull(call.getString("source")) { "source" }))
        val access = granted()
        val out = JSObject()

        // Records, not Health Connect's totals: totals only count apps on its priority list,
        // and its calorie total fills gaps with an estimate.
        if ("distance" in access) {
            out.put("distance", spans(readAll(DistanceRecord::class, range, origin)) { Triple(it.startTime, it.endTime, it.distance.inMeters) })
        }
        if ("activeCalories" in access) {
            out.put("activeCalories", spans(readAll(ActiveCaloriesBurnedRecord::class, range, origin)) { Triple(it.startTime, it.endTime, it.energy.inKilocalories) })
        }
        if ("totalCalories" in access) {
            out.put("totalCalories", spans(readAll(TotalCaloriesBurnedRecord::class, range, origin)) { Triple(it.startTime, it.endTime, it.energy.inKilocalories) })
        }
        if ("heartRate" in access) {
            val samples = JSArray()
            for (record in readAll(HeartRateRecord::class, range, origin)) for (s in record.samples) {
                samples.put(JSObject().put("at", s.time.toEpochMilli()).put("bpm", s.beatsPerMinute))
            }
            out.put("heartRate", samples)
        }
        if ("speed" in access) {
            val samples = JSArray()
            for (record in readAll(SpeedRecord::class, range, origin)) for (s in record.samples) {
                samples.put(JSObject().put("at", s.time.toEpochMilli()).put("mps", s.speed.inMetersPerSecond))
            }
            out.put("speed", samples)
        }
        if ("cadence" in access) {
            val samples = JSArray()
            for (record in readAll(StepsCadenceRecord::class, range, origin)) for (s in record.samples) {
                samples.put(JSObject().put("at", s.time.toEpochMilli()).put("spm", s.rate))
            }
            out.put("cadence", samples)
        }
        if ("steps" in access) {
            out.put("steps", spans(readAll(StepsRecord::class, range, origin)) { Triple(it.startTime, it.endTime, it.count.toDouble()) })
        }
        if ("elevation" in access) {
            out.put("elevation", spans(readAll(ElevationGainedRecord::class, range, origin)) { Triple(it.startTime, it.endTime, it.elevation.inMeters) })
        }
        val id = call.getString("id")
        if (id != null && "exercise" in access) out.put("route", routeOf(id))
        out
    }

    /** Health Connect's dialog to allow one workout's route: { id }. Resolves { state: 'data', points } or 'none'. */
    @PluginMethod
    fun requestRoute(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("NoId", "FAILED")
        try {
            startActivityForResult(call, ExerciseRouteRequestContract().createIntent(context, id), "routeAnswered")
        } catch (e: Exception) {
            call.reject(e.javaClass.simpleName, "FAILED")
        }
    }

    @ActivityCallback
    private fun routeAnswered(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val route = try {
            ExerciseRouteRequestContract().parseResult(result.resultCode, result.data)
        } catch (e: Exception) {
            null
        }
        call.resolve(if (route == null) JSObject().put("state", "none") else JSObject().put("state", "data").put("points", points(route)))
    }

    /** Names for the types the import rules know, plus common ones to show in the notes. */
    private fun exerciseTypeName(type: Int): String = when (type) {
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running_treadmill"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "biking"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "biking_stationary"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "swimming_pool"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming_open_water"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "strength_training"
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "weightlifting"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "interval_training"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "pilates"
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "stretching"
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "elliptical"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING -> "rowing"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "rowing_machine"
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING -> "stair_climbing"
        ExerciseSessionRecord.EXERCISE_TYPE_DANCING -> "dancing"
        ExerciseSessionRecord.EXERCISE_TYPE_SKIING -> "skiing"
        ExerciseSessionRecord.EXERCISE_TYPE_SNOWSHOEING -> "snowshoeing"
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS -> "tennis"
        ExerciseSessionRecord.EXERCISE_TYPE_SOCCER -> "soccer"
        else -> "workout"
    }
}
