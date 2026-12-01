package io.github.djickdjock.kata;

import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;

/** Opened by Health Connect when the user asks how Kata uses their data. */
public class PrivacyActivity extends Activity {

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        TextView text = new TextView(this);
        text.setText(R.string.health_privacy);
        text.setTextSize(18);
        text.setPadding(pad, pad * 4, pad, pad);
        setContentView(text);
    }
}
