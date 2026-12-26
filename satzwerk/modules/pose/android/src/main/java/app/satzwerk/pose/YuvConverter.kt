package app.satzwerk.pose

import java.nio.ByteBuffer

/** Eine Farbebene eines Videobilds. */
internal class Plane(val buffer: ByteBuffer, val rowStride: Int, val pixelStride: Int)

/** Verkleinertes, richtig gedrehtes Bild als ARGB-Pixel. */
internal class ArgbImage(val pixels: IntArray, val width: Int, val height: Int)

/**
 * Wandelt ein YUV-4:2:0-Bild in ARGB um und dreht und verkleinert es dabei in einem Durchgang.
 * [rotation] ist die Drehung im Uhrzeigersinn, mit der das Video angezeigt wird (0, 90, 180, 270).
 */
internal fun yuvToArgb(
  y: Plane,
  u: Plane,
  v: Plane,
  cropLeft: Int,
  cropTop: Int,
  cropWidth: Int,
  cropHeight: Int,
  rotation: Int,
  maxSide: Int
): ArgbImage {
  val swap = rotation == 90 || rotation == 270
  val fullWidth = if (swap) cropHeight else cropWidth
  val fullHeight = if (swap) cropWidth else cropHeight
  val scale = minOf(1.0, maxSide.toDouble() / maxOf(fullWidth, fullHeight))
  val width = maxOf(1, (fullWidth * scale).toInt())
  val height = maxOf(1, (fullHeight * scale).toInt())
  val pixels = IntArray(width * height)

  for (row in 0 until height) {
    val dy = row * fullHeight / height
    for (col in 0 until width) {
      val dx = col * fullWidth / width
      val sx: Int
      val sy: Int
      when (rotation) {
        90 -> {
          sx = dy
          sy = cropHeight - 1 - dx
        }
        180 -> {
          sx = cropWidth - 1 - dx
          sy = cropHeight - 1 - dy
        }
        270 -> {
          sx = cropWidth - 1 - dy
          sy = dx
        }
        else -> {
          sx = dx
          sy = dy
        }
      }
      val px = cropLeft + sx
      val py = cropTop + sy
      val luma = (y.buffer.get(py * y.rowStride + px * y.pixelStride).toInt() and 0xff) - 16
      val cb = (u.buffer.get(py / 2 * u.rowStride + px / 2 * u.pixelStride).toInt() and 0xff) - 128
      val cr = (v.buffer.get(py / 2 * v.rowStride + px / 2 * v.pixelStride).toInt() and 0xff) - 128
      val base = 1192 * maxOf(luma, 0)
      val r = ((base + 1634 * cr) shr 10).coerceIn(0, 255)
      val g = ((base - 833 * cr - 400 * cb) shr 10).coerceIn(0, 255)
      val b = ((base + 2066 * cb) shr 10).coerceIn(0, 255)
      pixels[row * width + col] = (0xff shl 24) or (r shl 16) or (g shl 8) or b
    }
  }
  return ArgbImage(pixels, width, height)
}
