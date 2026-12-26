package app.satzwerk.pose

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.atomic.AtomicInteger

private class PoseException(code: String, message: String, cause: Throwable?) : CodedException(code, message, cause)

class PoseModule : Module() {
  /** Jede neue Analyse und jeder Abbruch erhöht den Zähler; ältere Läufe hören dann auf. */
  private val currentRun = AtomicInteger(0)

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React Application Context is null" }

  override fun definition() = ModuleDefinition {
    Name("SatzwerkPose")

    Events("onProgress")

    AsyncFunction("analyzeAsync") Coroutine { uri: String, intervalMs: Double, maxDurationMs: Double ->
      val run = currentRun.incrementAndGet()
      withContext(Dispatchers.Default) { analyze(run, uri, intervalMs, maxDurationMs) }
    }

    AsyncFunction("saveFramesAsync") Coroutine { uri: String, timesMs: List<Double>, targets: List<String> ->
      withContext(Dispatchers.IO) { save(uri, timesMs, targets) }
    }

    Function("cancel") {
      currentRun.incrementAndGet()
      Unit
    }

    OnDestroy {
      currentRun.incrementAndGet()
    }
  }

  private fun analyze(run: Int, uri: String, intervalMs: Double, maxDurationMs: Double): Map<String, Any> {
    try {
      val track = PoseVideoAnalyzer(
        context,
        Uri.parse(uri),
        maxOf(20L, intervalMs.toLong()),
        maxDurationMs.toLong(),
        isCancelled = { currentRun.get() != run },
        onProgress = { sendEvent("onProgress", mapOf("progress" to it)) }
      ).run()
      return mapOf(
        "times" to track.times,
        "points" to track.points,
        "width" to track.width,
        "height" to track.height,
        "durationMs" to track.durationMs.toDouble()
      )
    } catch (e: CancelledException) {
      throw PoseException("ERR_POSE_CANCELLED", "Abgebrochen", e)
    } catch (e: Throwable) {
      // Auch fehlende Bibliotheken oder zu wenig Speicher sollen die App nicht beenden.
      throw PoseException("ERR_POSE_ANALYSIS", e.message ?: e.javaClass.simpleName, e)
    }
  }

  private fun save(uri: String, timesMs: List<Double>, targets: List<String>): List<Boolean> {
    try {
      return saveFrames(context, Uri.parse(uri), timesMs, targets.map { Uri.parse(it) })
    } catch (e: Throwable) {
      throw PoseException("ERR_POSE_FRAMES", e.message ?: e.javaClass.simpleName, e)
    }
  }
}
