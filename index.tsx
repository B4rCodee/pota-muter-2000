import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy, findStoreLazy } from "@webpack";
import { Button, Forms, Menu, React, showToast, Toasts, useState, UserStore } from "@webpack/common";

const MediaEngineStore = findStoreLazy("MediaEngineStore");
const VoiceActions = findByPropsLazy("toggleLocalMute");

function getNativeUtils(): any {
    try {
        return (window as any).DiscordNative?.nativeModules?.requireModule?.("discord_utils");
    } catch {
        return null;
    }
}

const MODIFIER_CODES = [
    "ControlLeft", "ControlRight",
    "ShiftLeft", "ShiftRight",
    "AltLeft", "AltRight",
    "MetaLeft", "MetaRight"
];

const CODE_TO_VK: Record<string, number> = (() => {
    const m: Record<string, number> = {
        ControlLeft: 0xA2, ControlRight: 0xA3,
        ShiftLeft: 0xA0, ShiftRight: 0xA1,
        AltLeft: 0xA4, AltRight: 0xA5,
        MetaLeft: 0x5B, MetaRight: 0x5C,

        Enter: 0x0D, NumpadEnter: 0x0D, Tab: 0x09, Space: 0x20,
        Backspace: 0x08, Escape: 0x1B, CapsLock: 0x14,
        Delete: 0x2E, Insert: 0x2D, Home: 0x24, End: 0x23,
        PageUp: 0x21, PageDown: 0x22,
        ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28,
        PrintScreen: 0x2C, ScrollLock: 0x91, Pause: 0x13,

        Semicolon: 0xBA, Equal: 0xBB, Comma: 0xBC, Minus: 0xBD,
        Period: 0xBE, Slash: 0xBF, Backquote: 0xC0,
        BracketLeft: 0xDB, Backslash: 0xDC, BracketRight: 0xDD, Quote: 0xDE,

        NumpadMultiply: 0x6A, NumpadAdd: 0x6B, NumpadSubtract: 0x6D,
        NumpadDecimal: 0x6E, NumpadDivide: 0x6F
    };
    for (let i = 0; i < 26; i++) m["Key" + String.fromCharCode(65 + i)] = 0x41 + i;
    for (let i = 0; i < 10; i++) m["Digit" + i] = 0x30 + i;
    for (let i = 0; i < 10; i++) m["Numpad" + i] = 0x60 + i;
    for (let i = 1; i <= 24; i++) m["F" + i] = 0x70 + (i - 1);
    return m;
})();

function prettyKey(code: string): string {
    const named: Record<string, string> = {
        ControlLeft: "Ctrl", ControlRight: "RCtrl",
        ShiftLeft: "Shift", ShiftRight: "RShift",
        AltLeft: "Alt", AltRight: "RAlt",
        MetaLeft: "Win", MetaRight: "RWin"
    };
    if (named[code]) return named[code];
    return code
        .replace(/^Key/, "")
        .replace(/^Digit/, "")
        .replace(/^Numpad/, "Num ")
        .replace(/^Arrow/, "")
        || code;
}

function sortCodes(codes: string[]): string[] {
    return [...codes].sort((a, b) => {
        const am = MODIFIER_CODES.includes(a) ? 0 : 1;
        const bm = MODIFIER_CODES.includes(b) ? 0 : 1;
        return am - bm;
    });
}

function formatKeybind(codes: string[]): string {
    if (!codes.length) return "Unset";
    return sortCodes(codes).map(prettyKey).join(" + ");
}

const settings = definePluginSettings({
    targetUserId: {
        type: OptionType.STRING,
        description: "User ID of the person to mute/unmute. Tip: right-click a user → \"PotaMuter: Set as target\".",
        default: ""
    },
    muteMode: {
        type: OptionType.SELECT,
        description: "How the keybind behaves",
        options: [
            { label: "Toggle — press once to mute, again to unmute", value: "toggle", default: true },
            { label: "Push-to-mute — muted only while the key is held", value: "hold" }
        ]
    },
    notify: {
        type: OptionType.BOOLEAN,
        description: "Show a toast when muting/unmuting",
        default: true
    },
    keybind: {
        type: OptionType.COMPONENT,
        description: "Keybind",
        component: () => <KeybindRecorder />
    },

    keyCodes: { type: OptionType.STRING, default: "[\"ControlLeft\",\"ShiftLeft\",\"KeyM\"]", hidden: true }
});

function getKeyCodes(): string[] {
    try {
        const parsed = JSON.parse(settings.store.keyCodes);
        return Array.isArray(parsed) ? parsed.filter(c => typeof c === "string") : [];
    } catch {
        return [];
    }
}

function setKeyCodes(codes: string[]) {
    settings.store.keyCodes = JSON.stringify(codes);
}

function KeybindRecorder() {
    const [recording, setRecording] = useState(false);
    const [, forceUpdate] = useState({});

    React.useEffect(() => {
        if (!recording) return;

        const held = new Set<string>();

        function down(e: KeyboardEvent) {
            e.preventDefault();
            e.stopPropagation();
            held.add(e.code);

            if (!MODIFIER_CODES.includes(e.code)) {
                setKeyCodes([...held]);
                setRecording(false);
                forceUpdate({});
                registerGlobal();
            }
        }
        function up(e: KeyboardEvent) {
            held.delete(e.code);
        }

        window.addEventListener("keydown", down, true);
        window.addEventListener("keyup", up, true);
        return () => {
            window.removeEventListener("keydown", down, true);
            window.removeEventListener("keyup", up, true);
        };
    }, [recording]);

    return (
        <Forms.FormSection>
            <Forms.FormTitle>Keybind</Forms.FormTitle>
            <Forms.FormText style={{ marginBottom: 8 }}>
                Current: <b>{formatKeybind(getKeyCodes())}</b>
                <br />
                <span style={{ opacity: 0.6 }}>
                    Works globally (even while a game is focused) on desktop Discord.
                </span>
            </Forms.FormText>
            <Button
                color={recording ? Button.Colors.RED : Button.Colors.BRAND}
                onClick={() => setRecording(r => !r)}
            >
                {recording ? "Press your combo…  (click to cancel)" : "Record keybind"}
            </Button>
        </Forms.FormSection>
    );
}

// ---- Muting ------------------------------------------------------------------

function isMuted(userId: string): boolean {
    try {
        return !!MediaEngineStore.isLocalMute(userId);
    } catch {
        return false;
    }
}

function applyMute(mute: boolean) {
    const userId = settings.store.targetUserId?.trim();
    if (!userId) {
        showToast("PotaMuter: no target user set", Toasts.Type.FAILURE);
        return;
    }

    if (isMuted(userId) !== mute) {
        try {
            VoiceActions.toggleLocalMute(userId);
        } catch {
            VoiceActions.toggleLocalMute({ userId });
        }
    }

    if (settings.store.notify) {
        const name = UserStore.getUser(userId)?.username ?? userId;
        showToast(
            `${name} ${mute ? "muted 🔇" : "unmuted 🔊"}`,
            mute ? Toasts.Type.FAILURE : Toasts.Type.SUCCESS
        );
    }
}

function onComboState(isDown: boolean) {
    if (settings.store.muteMode === "hold") {
        applyMute(isDown);
        return;
    }
    // toggle: act on press only
    if (!isDown) return;
    const userId = settings.store.targetUserId?.trim();
    if (!userId) {
        showToast("PotaMuter: no target user set", Toasts.Type.FAILURE);
        return;
    }
    applyMute(!isMuted(userId));
}


const KEYBIND_ID = 2000_06_30;

function unregisterGlobal() {
    try {
        getNativeUtils()?.inputEventUnregister?.(KEYBIND_ID);
    } catch {}
}

function registerGlobal(): boolean {
    const utils = getNativeUtils();
    if (!utils?.inputEventRegister) return false;

    unregisterGlobal();

    const combo = getKeyCodes()
        .map(code => [0, CODE_TO_VK[code]] as [number, number])
        .filter(pair => pair[1] != null);

    if (!combo.length) return false;

    try {
        utils.inputEventRegister(
            KEYBIND_ID,
            combo,
            (isDown: boolean) => onComboState(isDown),
            { blurred: true, focused: true, keydown: true, keyup: true }
        );
        return true;
    } catch (e) {
        console.error("[PotaMuter2000] Failed to register global keybind:", e);
        return false;
    }
}

const fbHeld = new Set<string>();
let fbActive = false;
let usingFallback = false;

function comboHasModifier(codes: string[]) {
    return codes.some(c => MODIFIER_CODES.includes(c));
}

function isEditableTarget(el: EventTarget | null): boolean {
    const node = el as HTMLElement | null;
    if (!node) return false;
    return node.tagName === "INPUT" || node.tagName === "TEXTAREA" || node.isContentEditable === true;
}

function fbDown(e: KeyboardEvent) {
    fbHeld.add(e.code);
    const codes = getKeyCodes();
    if (!codes.length) return;
    if (isEditableTarget(e.target) && !comboHasModifier(codes)) return;
    if (codes.every(c => fbHeld.has(c)) && !fbActive) {
        fbActive = true;
        e.preventDefault();
        onComboState(true);
    }
}

function fbUp(e: KeyboardEvent) {
    fbHeld.delete(e.code);
    const codes = getKeyCodes();
    if (fbActive && !codes.every(c => fbHeld.has(c))) {
        fbActive = false;
        onComboState(false);
    }
}

const userContextPatch: NavContextMenuPatchCallback = (children, { user }) => {
    if (!user) return;
    children.push(
        <Menu.MenuItem
            id="potamuter-set-target"
            label="PotaMuter: Set as target"
            action={() => {
                settings.store.targetUserId = user.id;
                showToast(`PotaMuter target → ${user.username}`, Toasts.Type.SUCCESS);
            }}
        />
    );
};

export default definePlugin({
    name: "PotaMuter2000",
    description: "Globally mute a chosen user with a configurable keybind — works even when Discord isn't focused (e.g. while gaming).",
    authors: [{ name: "potamuter", id: 0n }],
    settings,
    contextMenus: {
        "user-context": userContextPatch
    },
    start() {
        const global = registerGlobal();
        if (!global) {
            usingFallback = true;
            document.addEventListener("keydown", fbDown, true);
            document.addEventListener("keyup", fbUp, true);
            console.warn(
                "[PotaMuter2000] Native global keybind unavailable — falling back to focused-only " +
                "(the keybind will only work while Discord is the active window)."
            );
        }
    },
    stop() {
        unregisterGlobal();
        if (usingFallback) {
            document.removeEventListener("keydown", fbDown, true);
            document.removeEventListener("keyup", fbUp, true);
            usingFallback = false;
        }
        fbHeld.clear();
        fbActive = false;
    }
});
