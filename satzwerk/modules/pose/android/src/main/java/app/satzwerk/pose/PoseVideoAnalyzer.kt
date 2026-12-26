package app.satzwerk.pose

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.util.Log
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import kotlin.math.max
import kotlin.math.roundToInt

internal class CancelledException : Exception("Abgebrochen")

/** Körperpunkte eines Videos: je Bild 33 × (x, y, Sichtbarkeit), hintereinander. */
internal class PoseTrack(val times: List<Double>, val points: List<Double>, val width: Int, val height: Int, val durationMs: Long)

private const val TAG = "SatzwerkPose"
private const val MODEL = "pose_landmarker_full.task"
private const val POINTS = 33
private const val MAX_SIDE = 640
private const val CODEC_TIMEOUT_US = 10_000L
private const val MAX_IDLE_MS = 8_000L

internal class PoseVideoAnalyzer(
  private val context: Context,
  private val uri: Uri,
  private val intervalMs: Long,
  private val maxDurationMs: Long,
  private val isCancelled: () -> Boolean,
  private val onProgress: (Double) -> Unit
) {
  private val times = ArrayList<Double>()
  private val points = ArrayList<Double>()
  private var width = 0
  private var height = 0
  private var lastPercent = -1

  fun run(): PoseTrack {
    val meta = readMeta()
    val until = minOf(meta.durationMs, maxDurationMs)
    try {
      // Schneller Weg: Video einmal am Stück dekodieren.
      createLandmarker().use { decodeSequentially(it, meta.rotation, until) }
      if (times.isEmpty()) throw IllegalStateException("Keine Bilder dekodiert")
    } catch (e: CancelledException) {
      throw e
    } catch (e: Exception) {
      // Manche Formate (z. B. HDR) liefern keine lesbaren Bilder: dann Bild für Bild über das System.
      Log.w(TAG, "Dekodieren am Stück nicht möglich, nutze Einzelbilder", e)
      reset()
      createLandmarker().use { readSingleFrames(it, until) }
    }
    return PoseTrack(times, points, width, height, meta.durationMs)
  }

  private fun reset() {
    times.clear()
    points.clear()
    lastPercent = -1
  }

  private class Meta(val durationMs: Long, val rotation: Int)

  private fun readMeta(): Meta {
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(context, uri)
      val duration = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
      val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
      if (duration <= 0L) throw IllegalArgumentException("Das Video hat keine Länge")
      return Meta(duration, ((rotation % 360) + 360) % 360)
    } finally {
      retriever.release()
    }
  }

  private fun createLandmarker(): PoseLandmarker {
    val bytes = context.assets.open(MODEL).use { it.readBytes() }
    val model = ByteBuffer.allocateDirect(bytes.size)
    model.put(bytes)
    model.rewind()
    val options = PoseLandmarker.PoseLandmarkerOptions.builder()
      .setBaseOptions(BaseOptions.builder().setModelAssetBuffer(model).build())
      .setRunningMode(RunningMode.VIDEO)
      .setNumPoses(1)
      .build()
    return PoseLandmarker.createFromOptions(context, options)
  }

  private fun decodeSequentially(landmarker: PoseLandmarker, rotation: Int, until: Long) {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      extractor.setDataSource(context, uri, null)
      val track = (0 until extractor.trackCount).firstOrNull {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      } ?: throw IllegalStateException("Keine Videospur")
      extractor.selectTrack(track)
      val format = extractor.getTrackFormat(track)
      val mime = format.getString(MediaFormat.KEY_MIME) ?: throw IllegalStateException("Unbekanntes Format")
      format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
      val decoder = MediaCodec.createDecoderByType(mime)
      codec = decoder
      decoder.configure(format, null, null, 0)
      decoder.start()

      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var next = 0L
      var lastActivity = System.currentTimeMillis()
      while (true) {
        checkCancelled()
        if (!inputDone) {
          val input = decoder.dequeueInputBuffer(CODEC_TIMEOUT_US)
          if (input >= 0) {
            val buffer = decoder.getInputBuffer(input) ?: throw IllegalStateException("Kein Eingabepuffer")
            val size = extractor.readSampleData(buffer, 0)
            if (size < 0) {
              decoder.queueInputBuffer(input, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              decoder.queueInputBuffer(input, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
            lastActivity = System.currentTimeMillis()
          }
        }
        val output = decoder.dequeueOutputBuffer(info, CODEC_TIMEOUT_US)
        if (output >= 0) {
          val time = info.presentationTimeUs / 1000L
          if (info.size > 0 && time >= next && time <= until) {
            val image = decoder.getOutputImage(output) ?: throw IllegalStateException("Bild nicht lesbar")
            val bitmap = image.use { toBitmap(it, rotation) }
            detect(landmarker, bitmap, time, until)
            next = (time / intervalMs + 1) * intervalMs
          }
          decoder.releaseOutputBuffer(output, false)
          lastActivity = System.currentTimeMillis()
          if (time > until || info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
        } else if (System.currentTimeMillis() - lastActivity > MAX_IDLE_MS) {
          throw IllegalStateException("Decoder antwortet nicht")
        }
      }
    } finally {
      codec?.let {
        try {
          it.stop()
        } catch (e: IllegalStateException) {
          Log.w(TAG, "Decoder war schon gestoppt", e)
        }
        it.release()
      }
      extractor.release()
    }
  }

  private fun toBitmap(image: Image, rotation: Int): Bitmap {
    if (image.format != ImageFormat.YUV_420_888) throw IllegalStateException("Farbformat ${image.format}")
    val planes = image.planes.map { Plane(it.buffer, it.rowStride, it.pixelStride) }
    val crop = image.cropRect
    val argb = yuvToArgb(planes[0], planes[1], planes[2], crop.left, crop.top, crop.width(), crop.height(), rotation, MAX_SIDE)
    return Bitmap.createBitmap(argb.pixels, argb.width, argb.height, Bitmap.Config.ARGB_8888)
  }

  private fun readSingleFrames(landmarker: PoseLandmarker, until: Long) {
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(context, uri)
      var time = 0L
      while (time <= until) {
        checkCancelled()
        val frame = retriever.getFrameAtTime(time * 1000L, MediaMetadataRetriever.OPTION_CLOSEST)
        if (frame != null) detect(landmarker, scaled(frame, MAX_SIDE), time, until)
        time += intervalMs
      }
      if (times.isEmpty()) throw IllegalStateException("Das Video konnte nicht gelesen werden")
    } finally {
      retriever.release()
    }
  }

  private fun detect(landmarker: PoseLandmarker, bitmap: Bitmap, time: Long, until: Long) {
    width = bitmap.width
    height = bitmap.height
    val pose = landmarker.detectForVideo(BitmapImageBuilder(bitmap).build(), time).landmarks().firstOrNull()
    bitmap.recycle()
    times.add(time.toDouble())
    for (i in 0 until POINTS) {
      val p = pose?.getOrNull(i)
      points.add(rounded(p?.x()))
      points.add(rounded(p?.y()))
      points.add(rounded(p?.visibility()?.orElse(0f)))
    }
    val percent = (100.0 * time / max(1L, until)).toInt()
    if (percent != lastPercent) {
      lastPercent = percent
      onProgress(percent / 100.0)
    }
  }

  private fun rounded(value: Float?): Double {
    if (value == null || value.isNaN() || value.isInfinite()) return 0.0
    return Math.round(value * 10_000.0) / 10_000.0
  }

  private fun checkCancelled() {
    if (isCancelled()) throw CancelledException()
  }
}

/** Verkleinert auf höchstens [maxSide] Pixel und sorgt für ein Format, das das Modell lesen kann. */
internal fun scaled(source: Bitmap, maxSide: Int): Bitmap {
  val factor = maxSide.toDouble() / max(source.width, source.height)
  val sized = if (factor >= 1.0) {
    source
  } else {
    Bitmap.createScaledBitmap(source, max(1, (source.width * factor).roundToInt()), max(1, (source.height * factor).roundToInt()), true)
  }
  val result = if (sized.config == Bitmap.Config.ARGB_8888) {
    sized
  } else {
    sized.copy(Bitmap.Config.ARGB_8888, false) ?: throw IllegalStateException("Bild konnte nicht umgewandelt werden")
  }
  if (sized !== source && sized !== result) sized.recycle()
  if (source !== result) source.recycle()
  return result
}

/** Speichert Standbilder zu den Zeitpunkten als JPEG. Liefert je Bild, ob es geklappt hat. */
internal fun saveFrames(context: Context, uri: Uri, timesMs: List<Double>, targets: List<Uri>): List<Boolean> {
  val retriever = MediaMetadataRetriever()
  try {
    retriever.setDataSource(context, uri)
    return timesMs.zip(targets).map { (time, target) ->
      val frame = retriever.getFrameAtTime((time * 1000.0).toLong(), MediaMetadataRetriever.OPTION_CLOSEST)
      val path = target.path
      if (frame == null || path == null) {
        false
      } else {
        val image = scaled(frame, 1080)
        val saved = FileOutputStream(File(path)).use { image.compress(Bitmap.CompressFormat.JPEG, 82, it) }
        image.recycle()
        saved
      }
    }
  } finally {
    retriever.release()
  }
}
