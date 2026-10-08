package com.aistudio.fitmirror.qwertx.data

import android.graphics.Bitmap
import org.opencv.android.OpenCVLoader
import org.opencv.android.Utils
import org.opencv.core.Core
import org.opencv.core.CvType
import org.opencv.core.Mat
import org.opencv.core.MatOfPoint
import org.opencv.core.MatOfPoint2f
import org.opencv.core.Point
import org.opencv.core.Scalar
import org.opencv.core.Size
import org.opencv.imgproc.Imgproc

data class CardDetectionResult(
    val detected: Boolean = false,
    val aligned: Boolean = false,
    val corners: List<Pair<Float, Float>> = emptyList(),
    val message: String = ""
)

object CardDetector {

    private var openCvReady = false

    private fun ensureOpenCv() {
        if (!openCvReady) openCvReady = OpenCVLoader.initDebug()
    }

    fun analyze(source: Bitmap): CardDetectionResult {
        try {
            ensureOpenCv()
            if (!openCvReady) return CardDetectionResult(message = "OPENCV_INIT_FAILED")

            val scale = minOf(1f, 640f / maxOf(source.width, source.height))
            val bmp = if (scale < 1f)
                Bitmap.createScaledBitmap(
                    source,
                    (source.width * scale).toInt(),
                    (source.height * scale).toInt(),
                    true
                )
            else source

            val rgba = Mat()
            Utils.bitmapToMat(bmp, rgba)
            val gray = Mat()
            Imgproc.cvtColor(rgba, gray, Imgproc.COLOR_RGBA2GRAY)

            // ✅ CLAHE: کنتراست محلی را زیاد می‌کند (کارت سفید روی زمین روشن)
            val clahe = Imgproc.createCLAHE(3.0, Size(8.0, 8.0))
            val enhanced = Mat()
            clahe.apply(gray, enhanced)

            Imgproc.GaussianBlur(enhanced, enhanced, Size(5.0, 5.0), 0.0)

            // ✅ آستانه自适应 + Canny و ترکیب هر دو
            val edgesCanny = Mat()
            Imgproc.Canny(enhanced, edgesCanny, 30.0, 100.0)

            val edgesThresh = Mat()
            Imgproc.adaptiveThreshold(
                enhanced,
                edgesThresh,
                255.0,
                Imgproc.ADAPTIVE_THRESH_GAUSSIAN_C,
                Imgproc.THRESH_BINARY_INV,
                15,
                4.0
            )

            val edges = Mat()
            Core.bitwise_or(edgesCanny, edgesThresh, edges)
            Imgproc.dilate(edges, edges, Mat())
            Imgproc.erode(edges, edges, Mat())

            val contours = mutableListOf<MatOfPoint>()
            val hierarchy = Mat()
            Imgproc.findContours(
                edges, contours, hierarchy,
                Imgproc.RETR_LIST, Imgproc.CHAIN_APPROX_SIMPLE
            )

            val imgArea = rgba.rows().toDouble() * rgba.cols().toDouble()

            var best: MatOfPoint? = null
            var bestDiff = 9.0
            var bestArea = 0.0
            for (c in contours) {
                val a = Imgproc.contourArea(c)
                val ratio = a / imgArea
                if (ratio < 0.01 || ratio > 0.8) continue
                val c2f = MatOfPoint2f(*c.toArray())
                val rect = Imgproc.minAreaRect(c2f)
                val w = rect.size.width
                val h = rect.size.height
                c2f.release()
                if (w < 1 || h < 1) continue
                val aspect = maxOf(w, h) / minOf(w, h)
                if (aspect < 1.2 || aspect > 2.4) continue
                val diff = Math.abs(aspect - 1.586)
                if (diff < bestDiff - 0.001 || (Math.abs(diff - bestDiff) < 0.001 && a > bestArea)) {
                    bestDiff = diff
                    bestArea = a
                    best = c
                }
            }

            if (best == null) {
                releaseAll(rgba, gray, enhanced, edgesCanny, edgesThresh, edges, hierarchy)
                contours.forEach { it.release() }
                return CardDetectionResult(message = "NO_CARD(contours=${contours.size})")
            }

            val curve = MatOfPoint2f(*best.toArray())
            val peri = Imgproc.arcLength(curve, true)
            val approx = MatOfPoint2f()
            Imgproc.approxPolyDP(curve, approx, 0.02 * peri, true)
            var pts = approx.toArray().toList()

            if (pts.size != 4) {
                val approx2 = MatOfPoint2f()
                Imgproc.approxPolyDP(curve, approx2, 0.05 * peri, true)
                pts = approx2.toArray().toList()
                approx2.release()
            }

            if (pts.size != 4) {
                val rect = Imgproc.minAreaRect(curve)
                val arr = Array(4) { Point() }
                rect.points(arr)
                pts = arr.toList()
            }

            if (pts.size != 4) {
                releaseAll(rgba, gray, enhanced, edgesCanny, edgesThresh, edges, hierarchy, curve, approx)
                contours.forEach { it.release() }
                return CardDetectionResult(message = "SHAPE_FAIL")
            }

            val ordered = orderPoints(pts)
            val tl = ordered[0]; val tr = ordered[1]; val br = ordered[2]; val bl = ordered[3]

            val topW = dist(tl, tr)
            val bottomW = dist(bl, br)
            val leftH = dist(tl, bl)
            val rightH = dist(tr, br)

            val wRatio = minOf(topW, bottomW) / maxOf(topW, bottomW)
            val hRatio = minOf(leftH, rightH) / maxOf(leftH, rightH)
            val aligned = wRatio > 0.85 && hRatio > 0.85

            val normalized = ordered.map {
                Pair((it.x / bmp.width).toFloat(), (it.y / bmp.height).toFloat())
            }

            releaseAll(rgba, gray, enhanced, edgesCanny, edgesThresh, edges, hierarchy, curve, approx)
            contours.forEach { it.release() }

            return CardDetectionResult(
                detected = true,
                aligned = aligned,
                corners = normalized,
                message = if (aligned) "READY" else "TILT"
            )
        } catch (e: Exception) {
            return CardDetectionResult(message = "ERR:${e.message}")
        }
    }

    private fun dist(a: Point, b: Point) = Math.hypot(a.x - b.x, a.y - b.y)

    private fun orderPoints(pts: List<Point>): List<Point> {
        val bySum = pts.sortedBy { it.x + it.y }
        val byDiff = pts.sortedBy { it.y - it.x }
        val tl = bySum.first()
        val br = bySum.last()
        val tr = byDiff.first()
        val bl = byDiff.last()
        return listOf(tl, tr, br, bl)
    }

    private fun releaseAll(vararg mats: Mat) {
        mats.forEach { runCatching { it.release() } }
    }
}