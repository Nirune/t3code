import { requireNativeModule } from "expo";
import { Platform } from "react-native";

// Android 10 and later let an app add to Documents without a storage permission.
export function canSaveToDocuments(): boolean {
  return Platform.OS === "android" && Platform.Version >= 29;
}

/** Copies a local file into Documents/T3 Code on Android. */
export function saveToDocuments(uri: string, mimeType: string, name: string): Promise<void> {
  return requireNativeModule<{
    saveToDocuments(uri: string, mimeType: string, name: string): Promise<void>;
  }>("T3NativeControls").saveToDocuments(uri, mimeType, name);
}
