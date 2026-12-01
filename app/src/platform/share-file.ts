/** Android share sheet for a text file: false if the user cancelled, undefined on the web (the caller shares its own way). */
export async function shareFileNative(name: string, text: string, title: string): Promise<boolean | undefined> {
  if (!__ANDROID__) return undefined
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  // The cache folder is private to the app and shared through a one-off permission; the same day's file is overwritten.
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  try {
    await Share.share({ title, files: [uri] })
    return true
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return false
    throw e
  }
}
