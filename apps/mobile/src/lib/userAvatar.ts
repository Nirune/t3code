import { File, Paths } from "expo-file-system";

import { beginForegroundHandoff } from "./foreground-handoff";

export function userAvatarUri(fileName: string | undefined): string | null {
  return fileName ? new File(Paths.document, fileName).uri : null;
}

/** Lets the user crop a library photo; returns its stored file name, or null if they cancel. */
export async function pickUserAvatar(): Promise<string | null> {
  const endHandoff = beginForegroundHandoff();
  try {
    const ImagePicker = await import("expo-image-picker");
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    const picked = result.canceled ? undefined : result.assets[0];
    if (!picked) return null;
    // A new name each time, so image caches do not keep showing the previous photo.
    const fileName = `user-avatar-${Date.now()}.jpg`;
    await new File(picked.uri).copy(new File(Paths.document, fileName));
    return fileName;
  } finally {
    endHandoff();
  }
}

export function deleteUserAvatar(fileName: string | undefined) {
  if (!fileName) return;
  const file = new File(Paths.document, fileName);
  if (file.exists) file.delete();
}
