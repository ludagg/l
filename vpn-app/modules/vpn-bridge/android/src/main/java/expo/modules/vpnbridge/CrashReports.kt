package expo.modules.vpnbridge

import android.content.Context
import java.io.File

/**
 * Rapports de plantage, relus au lancement suivant et affichés dans le journal de l'app.
 * - Go (libbox) : Libbox.setup() écrit les paniques dans work/CrashReport-.log, puis les archive dans work/crash_reports/.
 * - Kotlin : exception non rattrapée, écrite par le gestionnaire installé ici.
 */
object CrashReports {
  @Volatile private var installed = false

  fun install(ctx: Context) {
    if (installed) return
    installed = true
    val file = File(ctx.applicationContext.filesDir, "crash-kotlin.log")
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { t, e ->
      runCatching { file.writeText("Thread ${t.name}\n" + android.util.Log.getStackTraceString(e)) }
      previous?.uncaughtException(t, e)
    }
  }

  /** Le rapport le plus récent (tronqué), ou "" ; les fichiers sont supprimés une fois lus. */
  fun take(ctx: Context): String {
    val dir = ctx.applicationContext.filesDir
    val work = File(dir, "work")
    val files = buildList {
      add(File(dir, "crash-kotlin.log"))
      work.listFiles { f -> f.name.startsWith("CrashReport") }?.let { addAll(it) }
      File(work, "crash_reports").listFiles()?.let { addAll(it) }
    }.filter { it.isFile && it.length() > 0 }
    val newest = files.maxByOrNull { it.lastModified() } ?: return ""
    val text = runCatching { newest.readText() }.getOrDefault("")
    files.forEach { runCatching { it.delete() } }
    return text.trim().take(3000)
  }
}
