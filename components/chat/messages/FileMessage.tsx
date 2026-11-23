import * as FileSystem from 'expo-file-system/legacy'
import * as Sharing from 'expo-sharing'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
} from 'react-native'

import { useAppSelector } from '@/hooks/useRedux'
import {
  downloadFileToCache,
  getLocalChatFilePath,
  resolveFileDownloadId,
} from '@/services/file.service'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
}

const FILE_BADGE: Record<string, { label: string; bg: string }> = {
  pdf: { label: 'PDF', bg: '#E64340' },
  doc: { label: 'DOC', bg: '#2B7DE9' },
  docx: { label: 'DOCX', bg: '#2B7DE9' },
  xls: { label: 'XLS', bg: '#1A9E5C' },
  xlsx: { label: 'XLSX', bg: '#1A9E5C' },
  ppt: { label: 'PPT', bg: '#E67E22' },
  pptx: { label: 'PPTX', bg: '#E67E22' },
  zip: { label: 'ZIP', bg: '#8E6B3A' },
  rar: { label: 'RAR', bg: '#8E6B3A' },
  '7z': { label: '7Z', bg: '#8E6B3A' },
  txt: { label: 'TXT', bg: '#8C8C8C' },
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 0) return ''
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`
}

function getFileBadge(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  return FILE_BADGE[ext] || { label: '?', bg: '#B0B0B0' }
}

function isLocalUri(url?: string) {
  if (!url) return false
  return url.startsWith('file:') || url.startsWith('content:') || url.startsWith('ph://')
}

const FONT_SCALE_CAP = 1.6

export default function FileMessage({ message, onLongPress }: Props) {
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, FONT_SCALE_CAP)
  const file = message.file
  const token = useAppSelector((state: any) => state.user.token)
  const [downloaded, setDownloaded] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState(0)

  const fileId = useMemo(
    () => resolveFileDownloadId({ fileId: file?.fileId, hash: file?.hash, url: file?.url }),
    [file?.fileId, file?.hash, file?.url]
  )
  const badge = getFileBadge(file?.name || '')
  const uploading = message.uploadStatus === 'uploading'
  const failed = message.uploadStatus === 'failed'
  const localPath = useMemo(
    () => (file ? getLocalChatFilePath({ fileId, fileName: file.name }) : ''),
    [file, fileId]
  )

  useEffect(() => {
    let cancelled = false
    if (!file || uploading || isLocalUri(file.url)) {
      setDownloaded(!!file && isLocalUri(file.url))
      return
    }
    FileSystem.getInfoAsync(localPath)
      .then(info => {
        if (!cancelled) setDownloaded(!!(info.exists && 'size' in info && (info.size ?? 0) > 0))
      })
      .catch(() => {
        if (!cancelled) setDownloaded(false)
      })
    return () => {
      cancelled = true
    }
  }, [file, localPath, uploading, message.uploadStatus])

  const ensureLocalFile = useCallback(async () => {
    if (!file) throw new Error('文件不存在')
    if (isLocalUri(file.url)) return file.url
    const uri = await downloadFileToCache({
      fileId,
      fileName: file.name,
      token,
      url: file.url,
      hash: file.hash,
      onProgress: pct => setProgress(pct),
    })
    setDownloaded(true)
    return uri
  }, [file, fileId, file?.hash, file?.url, token])

  const openOrShare = useCallback(
    async (title: string) => {
      if (!file || uploading) return
      if (failed) {
        Alert.alert('提示', '文件发送失败')
        return
      }
      try {
        setDownloading(true)
        setProgress(downloaded ? 100 : 0)
        const uri = await ensureLocalFile()
        const available = await Sharing.isAvailableAsync()
        if (!available) {
          Alert.alert('提示', '当前设备不支持打开或另存为')
          return
        }
        await Sharing.shareAsync(uri, { dialogTitle: title || file.name })
      } catch (err: any) {
        __DEV__ && console.warn('[file] 打开/另存为失败:', err)
        Alert.alert('提示', err?.message || '文件处理失败')
      } finally {
        setDownloading(false)
      }
    },
    [downloaded, ensureLocalFile, failed, file, uploading]
  )

  const handlePress = () => {
    openOrShare(file?.name || '打开文件')
  }

  const handleLongPress = () => {
    if (uploading) return
    if (onLongPress) {
      onLongPress()
      return
    }
    if (!file) return
    Alert.alert(file.name, undefined, [
      { text: '打开', onPress: () => openOrShare(file.name) },
      { text: '另存为', onPress: () => openOrShare('另存为') },
      { text: '取消', style: 'cancel' },
    ])
  }

  if (!file) return null

  const sizeText = formatFileSize(file.size)
  const statusText = uploading
    ? `发送中 ${Math.round(message.uploadProgress ?? 0)}%`
    : failed
      ? '发送失败'
      : downloading
        ? `下载中 ${progress}%`
        : downloaded
          ? sizeText
          : sizeText
            ? `${sizeText} · 未下载`
            : '未下载'

  return (
    <TouchableOpacity
      onPress={handlePress}
      onLongPress={handleLongPress}
      delayLongPress={350}
      activeOpacity={uploading ? 1 : 0.75}
      style={[
        styles.card,
        {
          minWidth: Math.round(210 * scale),
          maxWidth: Math.round(240 * scale),
          borderRadius: Math.round(8 * scale),
          paddingVertical: Math.round(12 * scale),
          paddingHorizontal: Math.round(12 * scale),
        },
      ]}
    >
      <View style={[styles.info, { marginRight: Math.round(10 * scale) }]}>
        <Text
          allowFontScaling={false}
          numberOfLines={2}
          style={[
            styles.name,
            { fontSize: Math.round(15 * scale), lineHeight: Math.round(20 * scale) },
          ]}
        >
          {file.name}
        </Text>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[
            styles.meta,
            failed && styles.metaFailed,
            {
              marginTop: Math.round(6 * scale),
              fontSize: Math.round(12 * scale),
              lineHeight: Math.round(16 * scale),
            },
          ]}
        >
          {statusText}
        </Text>
      </View>
      <View
        style={[
          styles.badge,
          {
            backgroundColor: badge.bg,
            width: Math.round(44 * scale),
            height: Math.round(44 * scale),
            borderRadius: Math.round(6 * scale),
          },
        ]}
      >
        {downloading || uploading ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text
            allowFontScaling={false}
            style={[styles.badgeText, { fontSize: Math.round(12 * scale) }]}
          >
            {badge.label}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: {
    minWidth: 210,
    maxWidth: 240,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E8E8E8',
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  info: {
    flex: 1,
    marginRight: 10,
  },
  name: {
    fontSize: 15,
    color: '#111',
    lineHeight: 20,
  },
  meta: {
    marginTop: 6,
    fontSize: 12,
    color: '#9B9B9B',
  },
  metaFailed: {
    color: '#E64340',
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
})
