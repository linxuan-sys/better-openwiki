import { Box, useInput, useStdin } from "ink";
import { useScreenSize, withFullScreen } from "fullscreen-ink";
import { ScrollView, type ScrollViewRef } from "ink-scroll-view";
import { useEffect, useRef, type PropsWithChildren } from "react";

const WHEEL_UP = 64;
const WHEEL_STEP = 3;
const WHEEL_PATTERN = new RegExp(
  `${String.fromCharCode(27)}\\[<(64|65);\\d+;\\d+M`,
);
const MOUSE_ON = "\x1b[?1000h\x1b[?1006h";
const MOUSE_OFF = "\x1b[?1000l\x1b[?1006l";

/** Full-screen scrollable shell: native ink viewport + SGR wheel scrolling. */
export function ScrollShell({ children }: PropsWithChildren) {
  const { height, width } = useScreenSize();
  const scrollRef = useRef<ScrollViewRef>(null);
  const followingRef = useRef(true);

  useEffect(() => {
    if (!process.stdout.isTTY) return;
    process.stdout.write(MOUSE_ON);
    const onData = (chunk: Buffer) => {
      const match = WHEEL_PATTERN.exec(chunk.toString("latin1"));
      if (!match) return;
      const direction = Number(match[1]) === WHEEL_UP ? -1 : 1;
      scrollRef.current?.scrollBy(direction * WHEEL_STEP);
      const view = scrollRef.current;
      if (view) {
        followingRef.current = view.getScrollOffset() >= view.getBottomOffset();
      }
    };
    process.stdin.on("data", onData);
    return () => {
      process.stdin.off("data", onData);
      process.stdout.write(MOUSE_OFF);
    };
  }, []);

  const { stdin } = useStdin();
  useInput(
    (_input, key) => {
      if (!key.pageUp && !key.pageDown) return;
      scrollRef.current?.scrollBy(key.pageUp ? -10 : 10);
      const view = scrollRef.current;
      if (view) {
        followingRef.current = view.getScrollOffset() >= view.getBottomOffset();
      }
    },
    { isActive: (stdin as { isTTY?: boolean }).isTTY === true },
  );

  return (
    <Box flexDirection="column" height={height} width={width}>
      <ScrollView
        ref={scrollRef}
        flexGrow={1}
        onContentHeightChange={() => {
          if (followingRef.current) scrollRef.current?.scrollToBottom();
        }}
      >
        {children}
      </ScrollView>
    </Box>
  );
}

/** Restore the main screen buffer even when a code path calls process.exit. */
export function restoreScreenOnExit(): void {
  process.on("exit", () => {
    process.stdout.write(`${MOUSE_OFF}\x1b[?25h\x1b[?1049l`);
  });
}

export { withFullScreen };
