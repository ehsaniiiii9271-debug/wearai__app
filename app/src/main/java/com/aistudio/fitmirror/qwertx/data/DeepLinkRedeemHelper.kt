package com.aistudio.fitmirror.qwertx.data

import android.content.Context
import android.net.Uri

object DeepLinkRedeemHelper {
    data class PendingRedeemInfo(
        val code: String? = null,
        val token: String? = null,
        val sellerPk: String? = null,
        val sellerName: String? = null
    )

    fun parse(uri: Uri?): PendingRedeemInfo {
        if (uri == null) return PendingRedeemInfo()

        val code = uri.getQueryParameter("code")?.trim()?.uppercase()
        val token = uri.getQueryParameter("token")?.trim() ?: uri.getQueryParameter("t")?.trim()
        val sellerPk = uri.getQueryParameter("pk") ?: uri.lastPathSegment
        val sellerName = uri.getQueryParameter("seller_name") ?: uri.getQueryParameter("seller")

        return PendingRedeemInfo(code = code, token = token, sellerPk = sellerPk, sellerName = sellerName)
    }

    fun savePendingCode(context: Context, code: String?, sellerName: String? = null, token: String? = null, sellerPk: String? = null) {
        if (code.isNullOrBlank() && token.isNullOrBlank()) return
        val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        val editor = prefs.edit()
        if (!code.isNullOrBlank()) editor.putString("pending_code", code.trim().uppercase())
        else if (!token.isNullOrBlank()) editor.remove("pending_code")
        if (!token.isNullOrBlank()) editor.putString("pending_token", token.trim())
        if (!sellerName.isNullOrBlank()) editor.putString("pending_seller_name", sellerName)
        if (!sellerPk.isNullOrBlank()) editor.putString("pending_seller_pk", sellerPk)
        editor.putLong("pending_code_saved_at", System.currentTimeMillis()).apply()
    }

    fun consumePendingCode(context: Context): PendingRedeemInfo {
        val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        val result = PendingRedeemInfo(
            code = prefs.getString("pending_code", null),
            token = prefs.getString("pending_token", null),
            sellerPk = prefs.getString("pending_seller_pk", null),
            sellerName = prefs.getString("pending_seller_name", "WearAI")
        )
        prefs.edit()
            .remove("pending_code")
            .remove("pending_token")
            .remove("pending_seller_pk")
            .remove("pending_seller_name")
            .apply()
        return result
    }

    fun readPendingCode(context: Context): PendingRedeemInfo {
        val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        return PendingRedeemInfo(
            code = prefs.getString("pending_code", null),
            token = prefs.getString("pending_token", null),
            sellerPk = prefs.getString("pending_seller_pk", null),
            sellerName = prefs.getString("pending_seller_name", "WearAI")
        )
    }
}
