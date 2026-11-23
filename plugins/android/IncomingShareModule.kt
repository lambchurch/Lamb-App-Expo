package com.psyche2024.connect

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File

/**
 * 其他应用通过 ACTION_SEND 把文件分享进来。
 * 先拷到缓存，再交给 JS 选会话发送。
 */
class IncomingShareModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  override fun initialize() {
    super.initialize()
    instance = this
  }

  override fun invalidate() {
    if (instance == this) instance = null
    super.invalidate()
  }

  @ReactMethod
  fun consume(promise: Promise) {
    promise.resolve(toArray(IncomingShareStore.drain()))
  }

  @ReactMethod fun addListener(eventName: String) = Unit

  @ReactMethod fun removeListeners(count: Int) = Unit

  private fun emit(files: List<Map<String, Any>>) {
    if (!reactContext.hasActiveReactInstance()) return
    reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT, toArray(files))
  }

  companion object {
    const val NAME = "IncomingShare"
    private const val EVENT = "incomingShare"
    private const val HANDLED = "incoming_share_handled"

    @Volatile private var instance: IncomingShareModule? = null

    fun deliver(context: Context, intent: Intent?) {
      if (intent == null || intent.getBooleanExtra(HANDLED, false)) return
      val action = intent.action
      if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return
      val files = intent.shareUris().mapNotNull { copyShare(context, it) }
      if (files.isEmpty()) return
      intent.putExtra(HANDLED, true)
      IncomingShareStore.add(files)
      instance?.emit(files)
    }

    private fun Intent.shareUris(): List<Uri> {
      val uris = mutableListOf<Uri>()
      val single =
          if (Build.VERSION.SDK_INT >= 33) {
            getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
          } else {
            @Suppress("DEPRECATION")
            getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
          }
      if (single != null) uris.add(single)
      val multi =
          if (Build.VERSION.SDK_INT >= 33) {
            getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
          } else {
            @Suppress("DEPRECATION")
            getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
          }
      if (multi != null) uris.addAll(multi)
      clipData?.let { clip ->
        for (index in 0 until clip.itemCount) {
          clip.getItemAt(index).uri?.let { uris.add(it) }
        }
      }
      return uris.distinct()
    }

    private fun copyShare(context: Context, uri: Uri): Map<String, Any>? {
      val resolver = context.contentResolver
      val mime = resolver.getType(uri) ?: "application/octet-stream"
      val name = displayName(context, uri) ?: fallbackName(mime)
      val dir = File(context.cacheDir, "incoming-share").apply { mkdirs() }
      val safe = name.replace(Regex("""[\\/:*?"<>|]"""), "_").take(80).ifBlank { "file" }
      val dest = File(dir, "${System.currentTimeMillis()}-$safe")
      try {
        resolver.openInputStream(uri)?.use { input ->
          dest.outputStream().use { output -> input.copyTo(output) }
        } ?: return null
      } catch (_: Exception) {
        return null
      }
      if (!dest.exists() || dest.length() <= 0L) return null
      return mapOf(
          "uri" to dest.toURI().toString(),
          "name" to name,
          "mime" to mime,
          "size" to dest.length(),
      )
    }

    private fun displayName(context: Context, uri: Uri): String? {
      context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (!cursor.moveToFirst()) return null
        val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        if (index < 0) return null
        return cursor.getString(index)?.takeIf { it.isNotBlank() }
      }
      return null
    }

    private fun fallbackName(mime: String): String {
      val ext =
          when {
            mime.startsWith("image/") -> "jpg"
            mime.startsWith("video/") -> "mp4"
            mime == "application/pdf" -> "pdf"
            else -> "bin"
          }
      return "shared.$ext"
    }

    private fun toArray(files: List<Map<String, Any>>): WritableArray {
      val array = Arguments.createArray()
      files.forEach { file ->
        val map = Arguments.createMap()
        map.putString("uri", file["uri"] as String)
        map.putString("name", file["name"] as String)
        map.putString("mime", file["mime"] as String)
        map.putDouble("size", (file["size"] as Number).toDouble())
        array.pushMap(map)
      }
      return array
    }
  }
}

private object IncomingShareStore {
  private val lock = Any()
  private val pending = mutableListOf<Map<String, Any>>()

  fun add(files: List<Map<String, Any>>) {
    synchronized(lock) { pending.addAll(files) }
  }

  fun drain(): List<Map<String, Any>> {
    synchronized(lock) {
      val copy = pending.toList()
      pending.clear()
      return copy
    }
  }
}
