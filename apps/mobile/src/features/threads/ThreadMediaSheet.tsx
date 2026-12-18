import { useAtomValue } from "@effect/atom-react";
import { LegendList } from "@legendapp/list/react-native";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { formatAttachmentSize } from "@t3tools/client-runtime/state/attachments";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { Image } from "expo-image";
import { AsyncResult } from "effect/reactivity";
import { T, useGT, useMessages } from "gt-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";

import { VideoAttachmentTile } from "../../components/VideoAttachmentTile";
import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { FilePreviewModal } from "../../components/ui/FilePreviewModal";
import type {
  FilePreviewItem,
  FilePreviewSource,
} from "../../components/ui/FilePreviewModal.types";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { VideoPreviewModal } from "../../components/ui/VideoPreviewModal";
import { useFormattingLocale } from "../../i18n/formattingLocale";
import { assetImageSource } from "../../lib/assetImageSource";
import { isPdfFile } from "../../lib/filePreview";
import { filePreviewKey } from "../../lib/filePreviewGallery";
import { tryOpenExternalUrl } from "../../lib/openExternalUrl";
import {
  mediaVideoPreviewUri,
  mediaVideoThumbnailKey,
  type MediaVideoPreviewSource,
} from "../../lib/videoPreviewSource";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { useAssetUrl, useRefreshAssetUrl } from "../../state/assets";
import {
  environmentThreadDetails,
  threadEnvironment,
  useEnvironmentThread,
} from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useSelectedThreadWorktree } from "../../state/use-selected-thread-worktree";
import { messageImageGallery, messageVideoSources } from "./messageImageGallery";
import {
  threadFiles,
  threadLinks,
  threadMediaMessages,
  type ThreadFileEntry,
  type ThreadLinkEntry,
} from "./threadMedia";

type ThreadMediaTarget = {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
};

type MediaTab = "media" | "files" | "links";

type MediaEntry =
  | { readonly kind: "image"; readonly key: string; readonly image: FilePreviewItem }
  | { readonly kind: "video"; readonly key: string; readonly video: MediaVideoPreviewSource };

const GRID_COLUMNS = 3;
const GRID_GAP = 2;
// One Load Earlier reads at most this many pages while they bring nothing new for the open tab.
const PAGES_PER_LOAD = 5;

const displayUrl = (url: string) => url.replace(/^https?:\/\//, "");

function MediaTile(props: {
  readonly item: FilePreviewItem;
  readonly size: number;
  readonly onPress: () => void;
}) {
  const gt = useGT();
  const { item } = props;
  const environmentId = "resource" in item ? item.environmentId : null;
  const resource = "resource" in item ? item.resource : null;
  const assetUrl = useAssetUrl(environmentId, resource);
  const refreshAssetUrl = useRefreshAssetUrl(environmentId, resource);
  const retried = useRef(false);
  const source =
    environmentId !== null && resource !== null
      ? assetUrl === null
        ? null
        : assetImageSource(environmentId, resource, assetUrl)
      : "uri" in item
        ? { uri: item.uri }
        : null;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={gt`Open ${{ name: item.name ?? "" }}`}
      onPress={props.onPress}
      className="items-center justify-center bg-subtle"
      style={{ width: props.size, height: props.size }}
    >
      {source === null ? (
        <AppActivityIndicator />
      ) : (
        <Image
          source={source}
          contentFit="cover"
          recyclingKey={filePreviewKey(item)}
          style={{ width: props.size, height: props.size }}
          onError={() => {
            if (retried.current) return;
            retried.current = true;
            void refreshAssetUrl();
          }}
        />
      )}
    </Pressable>
  );
}

function VideoTile(props: {
  readonly source: MediaVideoPreviewSource;
  readonly size: number;
  readonly onPress: () => void;
}) {
  const { source } = props;
  const assetUrl = useAssetUrl(
    "environmentId" in source ? source.environmentId : null,
    "resource" in source ? source.resource : null,
  );
  return (
    <VideoAttachmentTile
      name={source.name}
      sourceIdentifier={mediaVideoThumbnailKey(source)}
      thumbnailSource={mediaVideoPreviewUri(source, assetUrl)}
      {...(source.actionsSource === undefined ? {} : { actionsSource: source.actionsSource })}
      compact
      style={{ width: props.size, height: props.size }}
      onPress={props.onPress}
    />
  );
}

function MediaRow(props: {
  readonly icon: "doc.text" | "link";
  readonly title: string;
  readonly detail: string;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className="flex-row items-center gap-3 border-b border-border-subtle px-5 py-3 active:bg-subtle-strong"
    >
      <SymbolView name={props.icon} size={22} tintColorClassName="accent-foreground-muted" />
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-sm text-foreground" numberOfLines={1}>
          {props.title}
        </Text>
        <Text className="text-xs text-foreground-muted" numberOfLines={1}>
          {props.detail}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * The images, videos, files and web links shared in a thread, like a chat app's media page. It lists
 * what has loaded; Load Earlier pages in older history on request instead of fetching it all.
 */
export function ThreadMediaSheet({ route }: StaticScreenProps<ThreadMediaTarget>) {
  const gt = useGT();
  const formattingLocale = useFormattingLocale();
  const resolve = useMessages();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const target = route.params;
  const items = useAtomValue(environmentThreadDetails.visibleTurnItemsAtom(target));
  const history = useEnvironmentThread(target.environmentId, target.threadId).history;
  const loadEarlier = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    label: "load earlier thread history",
    reportFailure: false,
  });
  const { selectedThreadCwd } = useSelectedThreadWorktree();
  const [tab, setTab] = useState<MediaTab>("media");
  const [preview, setPreview] = useState<FilePreviewSource | null>(null);
  const [video, setVideo] = useState<MediaVideoPreviewSource | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [pagesLoaded, setPagesLoaded] = useState(0);
  const loadRunRef = useRef<{ tab: MediaTab; count: number; pagesLeft: number } | null>(null);

  const messages = threadMediaMessages(items);
  const mediaContext = {
    environmentId: target.environmentId,
    threadId: target.threadId,
    workspaceRoot: selectedThreadCwd,
  };
  const seenMedia = new Set<string>();
  const images: FilePreviewItem[] = [];
  const entries: MediaEntry[] = [];
  for (const message of messages) {
    for (const image of messageImageGallery(message, mediaContext)) {
      const key = filePreviewKey(image);
      if (seenMedia.has(key)) continue;
      seenMedia.add(key);
      images.push(image);
      entries.push({ kind: "image", key, image });
    }
    for (const source of messageVideoSources(message, mediaContext)) {
      const key = mediaVideoThumbnailKey(source);
      if (seenMedia.has(key)) continue;
      seenMedia.add(key);
      entries.push({ kind: "video", key, video: source });
    }
  }
  const files = threadFiles(messages);
  const links = threadLinks(messages);
  const counts: Record<MediaTab, number> = {
    media: entries.length,
    files: files.length,
    links: links.length,
  };

  const gapCount = history.gaps === undefined ? 0 : history.gaps.length;
  const hasEarlier = history.hasMoreHistory || gapCount > 0;
  const endLoadRun = () => {
    loadRunRef.current = null;
    setLoadingEarlier(false);
  };
  const requestPage = () => {
    const gap = history.gaps === undefined ? undefined : history.gaps[0];
    void loadEarlier({
      environmentId: target.environmentId,
      input: {
        threadId: target.threadId,
        ...(gap === undefined ? {} : { gapSeamItemId: gap.seamItemId }),
      },
    }).then((result) => {
      // Only a loaded page changes the history: noop, busy, error and failures would never wake the run.
      if (AsyncResult.isSuccess(result) && result.value._tag === "loaded") {
        setPagesLoaded((count) => count + 1);
      } else {
        endLoadRun();
      }
    });
  };
  const startLoadEarlier = () => {
    if (!hasEarlier || history.loading || loadRunRef.current !== null) return;
    loadRunRef.current = { tab, count: counts[tab], pagesLeft: PAGES_PER_LOAD - 1 };
    setLoadingEarlier(true);
    requestPage();
  };
  const continueLoadEarlier = useEffectEvent(() => {
    const run = loadRunRef.current;
    if (run === null) return;
    if (counts[run.tab] > run.count || run.pagesLeft <= 0 || !hasEarlier) {
      endLoadRun();
      return;
    }
    run.pagesLeft -= 1;
    requestPage();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- one Load Earlier keeps paging older history until the open tab gains an item, so a press is never a silent no-op
  useEffect(() => {
    continueLoadEarlier();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- runs once per loaded page, after its items render into the tab counts
  }, [pagesLoaded]);

  const formatDate = (at: number | null) =>
    at === null ? "" : new Date(at).toLocaleString(formattingLocale, { dateStyle: "medium" });

  const openFile = ({ attachment }: ThreadFileEntry) => {
    if (isPdfFile(attachment)) {
      setPreview({
        kind: "pdf",
        name: attachment.name,
        environmentId: target.environmentId,
        resource: {
          _tag: "attachment",
          attachmentId: attachment.id,
          fileName: attachment.name,
          mimeType: "application/pdf",
        },
      });
      return;
    }
    navigation.navigate("ThreadAttachment", {
      environmentId: String(target.environmentId),
      threadId: String(target.threadId),
      attachmentId: attachment.id,
      name: attachment.name,
      mimeType: attachment.mimeType,
      sizeBytes: String(attachment.sizeBytes),
    });
  };

  const tabs: ReadonlyArray<readonly [MediaTab, string]> = [
    ["media", gt({ context: "thread media tab" })`Media`],
    ["files", gt({ context: "thread media tab" })`Files`],
    ["links", gt({ context: "thread media tab" })`Links`],
  ];
  const empty =
    tab === "media"
      ? { title: gt`No media`, detail: gt`Images and videos shared in this thread show up here.` }
      : tab === "files"
        ? { title: gt`No files`, detail: gt`Files attached in this thread show up here.` }
        : {
            title: gt`No links`,
            detail: gt`Web links from your prompts and the agent's replies show up here.`,
          };
  const tileSize = Math.floor((width - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
  const rows: MediaEntry[][] = [];
  for (let index = 0; index < entries.length; index += GRID_COLUMNS) {
    rows.push(entries.slice(index, index + GRID_COLUMNS));
  }

  const emptyState = (
    <View className="items-center gap-2 px-8 pt-12">
      <SymbolView
        name={tab === "media" ? "photo" : tab === "files" ? "doc.text" : "link"}
        size={44}
        tintColorClassName="accent-foreground-muted"
      />
      <Text className="text-base font-t3-medium text-foreground">{empty.title}</Text>
      <Text className="text-center text-sm text-foreground-muted">{empty.detail}</Text>
    </View>
  );
  const loadEarlierFooter = hasEarlier ? (
    <View className="items-center gap-3 px-5 pb-8 pt-6">
      <Text className="text-center text-xs text-foreground-muted">
        {history.error === null ? (
          <T>Earlier messages aren't loaded yet.</T>
        ) : (
          <T>Earlier messages could not be loaded.</T>
        )}
      </Text>
      <Button
        size="compact"
        tone="secondary"
        icon="arrow.clockwise"
        label={gt`Load earlier messages`}
        loading={loadingEarlier || history.loading}
        onPress={startLoadEarlier}
      />
    </View>
  ) : null;

  return (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader title={gt`Thread media`} onClose={() => navigation.goBack()} />
      <ScreenContent>
        <View className="px-5 pb-3 pt-2">
          <View className="flex-row gap-1 rounded-2xl bg-grouped-card p-1">
            {tabs.map(([id, label]) => (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === id }}
                onPress={() => setTab(id)}
                className={`min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl ${
                  tab === id ? "bg-subtle" : ""
                }`}
              >
                <Text
                  className={`text-sm font-t3-medium ${
                    tab === id ? "text-foreground" : "text-foreground-muted"
                  }`}
                >
                  {label}
                </Text>
                <Text className="text-xs tabular-nums text-foreground-muted">{counts[id]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {tab === "media" ? (
          <LegendList
            key="media"
            renderScrollComponent={NativeScrollView}
            className="flex-1"
            data={rows}
            estimatedItemSize={tileSize + GRID_GAP}
            keyExtractor={(row) => row.map((entry) => entry.key).join("|")}
            nestedScrollEnabled
            ListEmptyComponent={emptyState}
            ListFooterComponent={loadEarlierFooter}
            renderItem={({ item: row }) => (
              <View className="flex-row" style={{ gap: GRID_GAP, marginBottom: GRID_GAP }}>
                {row.map((entry) =>
                  entry.kind === "image" ? (
                    <MediaTile
                      key={entry.key}
                      item={entry.image}
                      size={tileSize}
                      onPress={() => setPreview({ ...entry.image, gallery: images })}
                    />
                  ) : (
                    <VideoTile
                      key={entry.key}
                      source={entry.video}
                      size={tileSize}
                      onPress={() => setVideo(entry.video)}
                    />
                  ),
                )}
              </View>
            )}
          />
        ) : tab === "files" ? (
          <LegendList
            key="files"
            renderScrollComponent={NativeScrollView}
            className="flex-1"
            data={files}
            estimatedItemSize={64}
            keyExtractor={(entry) => entry.attachment.id}
            nestedScrollEnabled
            ListEmptyComponent={emptyState}
            ListFooterComponent={loadEarlierFooter}
            renderItem={({ item: entry }) => (
              <MediaRow
                icon="doc.text"
                title={entry.attachment.name}
                detail={[
                  formatAttachmentSize(entry.attachment.sizeBytes, resolve, formattingLocale),
                  formatDate(entry.at),
                ]
                  .filter((part) => part !== "")
                  .join(" · ")}
                onPress={() => openFile(entry)}
              />
            )}
          />
        ) : (
          <LegendList
            key="links"
            renderScrollComponent={NativeScrollView}
            className="flex-1"
            data={links}
            estimatedItemSize={64}
            keyExtractor={(entry: ThreadLinkEntry) => entry.url}
            nestedScrollEnabled
            ListEmptyComponent={emptyState}
            ListFooterComponent={loadEarlierFooter}
            renderItem={({ item: entry }) => (
              <MediaRow
                icon="link"
                title={entry.label ?? displayUrl(entry.url)}
                detail={[entry.label === null ? "" : displayUrl(entry.url), formatDate(entry.at)]
                  .filter((part) => part !== "")
                  .join(" · ")}
                onPress={() => void tryOpenExternalUrl(entry.url)}
              />
            )}
          />
        )}
      </ScreenContent>
      <FilePreviewModal source={preview} onRequestClose={() => setPreview(null)} />
      <VideoPreviewModal source={video} onRequestClose={() => setVideo(null)} />
    </View>
  );
}
