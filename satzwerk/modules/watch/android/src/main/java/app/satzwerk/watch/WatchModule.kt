package app.satzwerk.watch

import android.content.Context
import android.net.Uri
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.tasks.await
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

private const val OPS_PATH = "/satzwerk/op"
private const val CAPABILITY = "satzwerk_watch"

/** Datenaustausch mit der Uhr-App über die Wearable Data Layer API. Die Regeln dazu stehen in src/domain/watch.ts. */
class WatchModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React Application Context is null" }

  private val data: DataClient
    get() = Wearable.getDataClient(context)

  private fun prefixUri(path: String): Uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(path).build()

  override fun definition() = ModuleDefinition {
    Name("SatzwerkWatch")

    Events("onOps")

    OnCreate { instance = this@WatchModule }

    OnDestroy { if (instance === this@WatchModule) instance = null }

    AsyncFunction("statusAsync") Coroutine { -> status() }

    AsyncFunction("putAsync") Coroutine { path: String, json: String, urgent: Boolean ->
      val request = PutDataRequest.create(path).setData(json.toByteArray())
      data.putDataItem(if (urgent) request.setUrgent() else request).await()
      Unit
    }

    AsyncFunction("removeAsync") Coroutine { path: String ->
      data.deleteDataItems(prefixUri(path)).await()
      Unit
    }

    AsyncFunction("pathsAsync") Coroutine { prefix: String -> read(prefix) { it.first } }

    AsyncFunction("opsAsync") Coroutine { -> read(OPS_PATH) { it.second } }

    Function("settled") {
      waiting?.countDown()
      Unit
    }
  }

  private suspend fun <T> read(prefix: String, pick: (Pair<String, String>) -> T): List<T> {
    val items = data.getDataItems(prefixUri(prefix), DataClient.FILTER_PREFIX).await()
    try {
      return items.map { pick((it.uri.path ?: "") to (it.data?.toString(Charsets.UTF_8) ?: "")) }
    } finally {
      items.release()
    }
  }

  private suspend fun status(): Map<String, Any> = try {
    val installed = Wearable.getCapabilityClient(context)
      .getCapability(CAPABILITY, CapabilityClient.FILTER_REACHABLE).await().nodes.map { it.id }.toSet()
    val nodes = Wearable.getNodeClient(context).connectedNodes.await()
    mapOf(
      "available" to true,
      "watches" to nodes.map { mapOf("name" to it.displayName, "installed" to (it.id in installed)) }
    )
  } catch (e: ApiException) {
    // Keine Wear-OS-App bzw. keine Google Play-Dienste auf diesem Handy.
    mapOf("available" to false, "watches" to emptyList<Any>())
  }

  companion object {
    @Volatile
    private var instance: WatchModule? = null

    @Volatile
    private var waiting: CountDownLatch? = null

    /** Meldet neue Änderungen an JavaScript und wartet kurz, bis sie verarbeitet sind. */
    fun notifyOps(maxWaitMs: Long) {
      val module = instance ?: return
      val latch = CountDownLatch(1)
      waiting = latch
      module.sendEvent("onOps", emptyMap<String, Any>())
      latch.await(maxWaitMs, TimeUnit.MILLISECONDS)
    }
  }
}
