package expo.modules.rawprinter

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.InetSocketAddress
import java.net.Socket
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

// Direct printing: raw ESC/POS bytes to a network printer (Devices → Printers, port 9100), the same as the current POS's RawPrinter plugin.
// AsyncFunction runs off the main thread, so the socket never blocks the screen.
class RawPrinterModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RawPrinter")
    AsyncFunction("print") { host: String, port: Int, data: String, timeout: Int ->
      Socket().use { s ->
        s.connect(InetSocketAddress(host, port), timeout)
        s.soTimeout = timeout
        val out = s.getOutputStream()
        out.write(Base64.decode(data, Base64.DEFAULT))
        out.flush()
      }
      true
    }
    // One receipt line the printer can't print as text (Arabic, …) drawn as a picture: ESC/POS raster bytes (GS v 0), base64.
    // Android shapes and orders the Arabic letters. The line keeps the receipt's layout: its leading spaces, a centred line
    // stays centred, and an amount at the end (after 2+ spaces) stays at the right edge.
    AsyncFunction("raster") { line: String, width: Int, cols: Int -> Base64.encodeToString(raster(line, width, cols), Base64.NO_WRAP) }
  }

  private fun raster(line: String, width: Int, cols: Int): ByteArray {
    val cw = width.toFloat() / cols                                   // one character of the printer's own font (12 dots)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK; textSize = cw * 2f; typeface = Typeface.DEFAULT }
    val fm = paint.fontMetrics
    val h = ceil(fm.descent - fm.ascent).toInt() + 4
    val bmp = Bitmap.createBitmap(width, h, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)
    c.drawColor(Color.WHITE)
    val y = 2 - fm.ascent
    val body = line.trimEnd()
    val lead = body.length - body.trimStart().length
    // draws text from x, squeezed (down to 60%) and then cut so it ends before `end`
    fun put(t: String, x: Float, end: Float) {
      val room = end - x
      val w = paint.measureText(t)
      paint.textScaleX = if (w > room && w > 0) max(0.6f, room / w) else 1f
      c.save(); c.clipRect(x, 0f, end, h.toFloat()); c.drawText(t, x, y, paint); c.restore()
      paint.textScaleX = 1f
    }
    val m = Regex("^(.*\\S)\\s{2,}(\\S+)$").find(body)
    if (m != null) {
      val right = m.groupValues[2]
      val rw = paint.measureText(right)
      c.drawText(right, width - rw, y, paint)
      put(m.groupValues[1].trimStart(), lead * cw, width - rw - cw)
    } else {
      val t = body.trim()
      val n = t.codePointCount(0, t.length)
      val centred = lead > 0 && abs(lead - (cols - n) / 2) <= 1
      val x = if (centred) max(0f, (width - paint.measureText(t)) / 2) else lead * cw
      put(t, min(x, width - cw), width.toFloat())
    }
    // 1 bit a dot, 8 dots a byte, a dot printed where the picture is dark
    val wb = (width + 7) / 8
    val out = ByteArray(8 + wb * h)
    out[0] = 0x1d; out[1] = 0x76; out[2] = 0x30; out[3] = 0
    out[4] = (wb and 0xff).toByte(); out[5] = (wb shr 8).toByte(); out[6] = (h and 0xff).toByte(); out[7] = (h shr 8).toByte()
    val px = IntArray(width)
    for (row in 0 until h) {
      bmp.getPixels(px, 0, width, 0, row, width, 1)
      for (col in 0 until width) {
        val p = px[col]
        val lum = (Color.red(p) * 299 + Color.green(p) * 587 + Color.blue(p) * 114) / 1000
        if (lum < 128) { val i = 8 + row * wb + col / 8; out[i] = (out[i].toInt() or (0x80 shr (col % 8))).toByte() }
      }
    }
    bmp.recycle()
    return out
  }
}
