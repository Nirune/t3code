import type { ChatAttachment, EnvironmentId, ThreadId } from "@t3tools/contracts";
import { imageMimeType } from "@t3tools/shared/image";
import { videoMimeType } from "@t3tools/shared/video";
import type { FilePreviewItem } from "../../components/ui/FilePreviewModal.types";
import { remoteAttachmentImageSource } from "../../lib/filePreviewGallery";
import { markdownImageSources, markdownLinkTargets } from "../../lib/markdownImageSources";
import { resolveMarkdownMediaPreview } from "../../lib/markdownMedia";
import {
  attachmentVideoPreviewSource,
  type MediaVideoPreviewSource,
} from "../../lib/videoPreviewSource";
import { isFileAttachment } from "./threadMedia";

export function messageImageGallery(
  message: { readonly text: string; readonly attachments?: readonly ChatAttachment[] },
  context: {
    environmentId: EnvironmentId;
    threadId: ThreadId;
    workspaceRoot: string | null | undefined;
  },
): FilePreviewItem[] {
  const images: FilePreviewItem[] = [];
  for (const attachment of message.attachments ?? []) {
    if (attachment.type !== "image" && imageMimeType(attachment) === null) continue;
    images.push(remoteAttachmentImageSource(context.environmentId, attachment.id, attachment));
  }
  for (const href of markdownImageSources(message.text)) {
    const preview = resolveMarkdownMediaPreview(href, { ...context, imageEmbed: true });
    if (preview?.kind === "image") images.push(preview.source);
  }
  return images;
}

/** The videos a message shows: video file attachments and video embeds in its text. */
export function messageVideoSources(
  message: { readonly text: string; readonly attachments?: readonly ChatAttachment[] },
  context: {
    environmentId: EnvironmentId;
    threadId: ThreadId;
    workspaceRoot: string | null | undefined;
  },
): MediaVideoPreviewSource[] {
  const videos: MediaVideoPreviewSource[] = [];
  for (const attachment of message.attachments ?? []) {
    if (isFileAttachment(attachment) && videoMimeType(attachment) !== null) {
      videos.push(attachmentVideoPreviewSource(context.environmentId, attachment));
    }
  }
  for (const href of markdownImageSources(message.text)) {
    const preview = resolveMarkdownMediaPreview(href, { ...context, imageEmbed: true });
    if (preview?.kind === "video") videos.push(preview.source);
  }
  for (const href of markdownLinkTargets(message.text)) {
    const preview = resolveMarkdownMediaPreview(href, context);
    if (preview?.kind === "video") videos.push(preview.source);
  }
  return videos;
}
