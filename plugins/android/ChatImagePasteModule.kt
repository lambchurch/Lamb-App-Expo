package com.psyche2024.connect

import android.content.ClipData
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.view.ActionMode
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.util.ReactFindViewUtil
import java.io.ByteArrayOutputStream
import java.util.Collections
import java.util.WeakHashMap

/**
 * 聊天输入框走系统长按菜单里的「粘贴」。
 * 剪贴板是图片时拦下来发给 JS；是文字时交给系统原样贴入。
 */
class ChatImagePasteModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ChatImagePasteMenu"

  private val installed = Collections.newSetFromMap(WeakHashMap<EditText, Boolean>())

  override fun initialize() {
    super.initialize()
    ReactFindViewUtil.addViewsListener(
        { view, _ ->
          reactContext.runOnUiQueueThread {
            val inputs = ArrayList<EditText>()
            if (view is EditText) inputs.add(view)
            collectComposers(view, true, inputs)
            inputs.forEach { install(it) }
          }
        },
        setOf(COMPOSER_ID),
    )
  }

  @ReactMethod
  fun addListener(eventName: String) = Unit

  @ReactMethod
  fun removeListeners(count: Int) = Unit

  @ReactMethod
  fun attach() {
    reactContext.runOnUiQueueThread { attachVisibleInputs() }
  }

  private fun attachVisibleInputs() {
    val decor = reactContext.currentActivity?.window?.decorView ?: return
    val inputs = ArrayList<EditText>()
    collectComposers(decor, false, inputs)
    inputs.forEach { install(it) }
  }

  private fun collectComposers(view: View, parentIsComposer: Boolean, out: MutableList<EditText>) {
    val composer = parentIsComposer || isComposer(view)
    if (composer && view is EditText) out.add(view)
    if (view is ViewGroup) {
      for (index in 0 until view.childCount) {
        collectComposers(view.getChildAt(index), composer, out)
      }
    }
  }

  private fun isComposer(view: View): Boolean {
    if (view.tag == COMPOSER_ID) return true
    val nativeId = view.getTag(com.facebook.react.R.id.view_tag_native_id) as? String
    if (nativeId == COMPOSER_ID) return true
    val testId = view.getTag(com.facebook.react.R.id.react_test_id) as? String
    return testId == COMPOSER_ID
  }

  private fun install(editText: EditText) {
    if (!installed.add(editText)) return
    val callback =
        object : ActionMode.Callback {
          override fun onCreateActionMode(mode: ActionMode, menu: Menu): Boolean {
            menu.removeItem(android.R.id.pasteAsPlainText)
            return true
          }

          override fun onPrepareActionMode(mode: ActionMode, menu: Menu): Boolean = false

          override fun onActionItemClicked(mode: ActionMode, item: MenuItem): Boolean {
            if (item.itemId != android.R.id.paste) return false
            val payload = readClipboardImage() ?: return false
            emit(payload)
            mode.finish()
            return true
          }

          override fun onDestroyActionMode(mode: ActionMode) = Unit
        }
    editText.customInsertionActionModeCallback = callback
    editText.customSelectionActionModeCallback = callback
  }

  private fun readClipboardImage(): Map<String, Any>? {
    val clip =
        reactContext.currentActivity
            ?.getSystemService(android.content.Context.CLIPBOARD_SERVICE)
            ?.let { it as android.content.ClipboardManager }
            ?.primaryClip
            ?: return null
    if (!hasImage(clip)) return null
    val resolver = reactContext.contentResolver
    for (index in 0 until clip.itemCount) {
      val uri = clip.getItemAt(index).uri ?: continue
      val mime = resolver.getType(uri) ?: ""
      if (!mime.startsWith("image/")) continue
      val bitmap =
          try {
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
          } catch (_: Exception) {
            null
          } ?: continue
      return encode(bitmap)
    }
    return null
  }

  private fun hasImage(clip: ClipData): Boolean {
    val description = clip.description
    for (index in 0 until description.mimeTypeCount) {
      if (description.getMimeType(index).startsWith("image/")) return true
    }
    return false
  }

  private fun encode(source: Bitmap): Map<String, Any> {
    val bitmap = scale(source)
    val width = bitmap.width
    val height = bitmap.height
    val bytes = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 85, bytes)
    if (bitmap !== source) {
      source.recycle()
      bitmap.recycle()
    }
    return mapOf(
        "data" to "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP),
        "width" to width,
        "height" to height,
    )
  }

  private fun scale(bitmap: Bitmap): Bitmap {
    val longest = maxOf(bitmap.width, bitmap.height)
    if (longest <= MAX_EDGE) return bitmap
    val ratio = MAX_EDGE.toFloat() / longest
    return Bitmap.createScaledBitmap(
        bitmap,
        (bitmap.width * ratio).toInt().coerceAtLeast(1),
        (bitmap.height * ratio).toInt().coerceAtLeast(1),
        true,
    )
  }

  private fun emit(payload: Map<String, Any>) {
    val map = Arguments.createMap()
    map.putString("data", payload["data"] as String)
    map.putDouble("width", (payload["width"] as Int).toDouble())
    map.putDouble("height", (payload["height"] as Int).toDouble())
    reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT, map)
  }

  companion object {
    private const val COMPOSER_ID = "chat-composer"
    private const val EVENT = "chatImagePaste"
    private const val MAX_EDGE = 1600
  }
}
