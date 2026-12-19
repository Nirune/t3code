import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { AsyncResult } from "effect/reactivity";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { getMessages } from "gt-react-native";
import { useEffect } from "react";
import { AppState } from "react-native";

import { showAndroidLocalAlert } from "../agent-awareness/androidNotifications";
import { isAudioSessionHeld } from "../../lib/audioSession";
import { appAtomRegistry } from "../../state/atom-registry";
import { mobilePreferencesAtom } from "../../state/preferences";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentThreadShells } from "../../state/threads";
import { localAlertData } from "./localAlert";
import {
  createSoundEffectThrottle,
  nextThreadSoundEffect,
  type SoundEffect,
  type ThreadSoundMemories,
} from "./soundEffects";

// The requires make Metro bundle each file as an Android raw resource named after its path.
// Both expo-asset and React Native's resolver hand back an empty URI for them in release builds,
// so release plays the raw resource by name, which expo-audio opens without a scheme.
const SOURCES: Record<SoundEffect, { readonly module: number; readonly rawName: string }> = {
  send: { module: require("../../../assets/sounds/send.wav"), rawName: "assets_sounds_send" },
  replyDone: {
    module: require("../../../assets/sounds/reply_done.wav"),
    rawName: "assets_sounds_reply_done",
  },
  needsInput: {
    module: require("../../../assets/sounds/needs_input.wav"),
    rawName: "assets_sounds_needs_input",
  },
  answered: {
    module: require("../../../assets/sounds/answered.wav"),
    rawName: "assets_sounds_answered",
  },
  error: { module: require("../../../assets/sounds/error.wav"), rawName: "assets_sounds_error" },
};

const players = new Map<SoundEffect, AudioPlayer>();

function loadPlayer(effect: SoundEffect): AudioPlayer {
  let player = players.get(effect);
  if (player === undefined) {
    const source = SOURCES[effect];
    player = createAudioPlayer(__DEV__ ? source.module : { uri: source.rawName });
    players.set(effect, player);
  }
  return player;
}

const admits = createSoundEffectThrottle();

function readSoundPreferences() {
  const result = appAtomRegistry.get(mobilePreferencesAtom);
  const preferences = AsyncResult.isSuccess(result) ? result.value : null;
  return {
    enabled: preferences?.soundEffectsEnabled !== false,
    send: preferences?.soundEffectsSend !== false,
    localAlerts: preferences?.localAlertsEnabled === true,
  };
}

/** Plays a UI sound unless sounds are off, dictation or media holds audio, or a burst just played. */
export function playSoundEffect(effect: SoundEffect, options?: { readonly preview?: boolean }) {
  const preferences = readSoundPreferences();
  if (options?.preview !== true) {
    if (!preferences.enabled || (effect === "send" && !preferences.send)) return;
  }
  if (isAudioSessionHeld() || !admits(effect, Date.now())) return;
  try {
    const player = loadPlayer(effect);
    void player.seekTo(0);
    player.play();
  } catch (error) {
    console.warn("[sound-effects] playback failed", error);
  }
}

/**
 * Plays a sound when any listed thread finishes, fails, hits a limit, or starts or stops waiting
 * on you, and posts a notification for those while the app is in the background.
 */
export function SoundEffectsCoordinator() {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to thread shells for the life of the app to play sounds outside React
  useEffect(() => {
    let memories: ThreadSoundMemories | null = null;
    const update = () => {
      const connected = new Set(appAtomRegistry.get(connectedEnvironmentIdsAtom));
      const now = new Date().toISOString();
      const shells = appAtomRegistry
        .get(environmentThreadShells.quietThreadShellsAtom)
        .filter((shell) => connected.has(shell.environmentId) && !effectiveSnoozed(shell, { now }));
      const next = nextThreadSoundEffect(memories, shells);
      memories = next.memories;
      if (next.effect !== null) playSoundEffect(next.effect);
      // Only while the app is out of sight; in front, the sound is enough.
      if (
        next.alerts.length > 0 &&
        AppState.currentState !== "active" &&
        readSoundPreferences().localAlerts
      ) {
        void getMessages().then((m) => {
          for (const alert of next.alerts) showAndroidLocalAlert(localAlertData(alert, m));
        });
      }
    };
    const unsubscribes = [
      appAtomRegistry.subscribe(environmentThreadShells.quietThreadShellsAtom, update),
      appAtomRegistry.subscribe(connectedEnvironmentIdsAtom, update),
    ];
    update();
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }, []);
  return null;
}
