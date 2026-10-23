import * as ImagePicker from 'expo-image-picker'

/** iOS 默认会给出杜比视界 HEVC，Android 模拟器/部分机型解不了，统一导出 H.264。 */
export const chatLibraryPickerOptions: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images', 'videos'],
  allowsMultipleSelection: true,
  quality: 0.7,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
}

export const chatCameraPickerOptions: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images', 'videos'],
  quality: 0.7,
  videoMaxDuration: 60,
  videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
  videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
}
