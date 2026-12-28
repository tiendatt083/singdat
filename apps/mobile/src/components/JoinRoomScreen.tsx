import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { SingDatLogo } from './SingDatLogo';

interface JoinRoomScreenProps {
  initialCode?: string;
  isJoining: boolean;
  error: string | null;
  onClearError: () => void;
  onJoin: (roomCode: string) => Promise<boolean>;
}

const CODE_LENGTH = 6;

/**
 * Màn hình vào phòng (Join Room):
 * - Logo SingDat đồng nhất với TV (Cyan/Magenta).
 * - 6 ô nhập số tách rời mở sẵn bàn phím số (`inputMode="numeric"`), hỗ trợ dán 6 số.
 * - Nút "Vào phòng" & báo lỗi tiếng Việt rõ ràng khi nhập sai hoặc TV chưa bật.
 */
export function JoinRoomScreen({
  initialCode = '',
  isJoining,
  error,
  onClearError,
  onJoin,
}: JoinRoomScreenProps) {
  const [digits, setDigits] = useState<string[]>(() => {
    const clean = initialCode.replace(/\D/g, '').slice(0, CODE_LENGTH);
    return Array.from({ length: CODE_LENGTH }, (_, idx) => clean[idx] ?? '');
  });

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const joinedCode = digits.join('');
  const isComplete = joinedCode.length === CODE_LENGTH;

  useEffect(() => {
    if (!isJoining) {
      inputRefs.current[0]?.focus();
    }
  }, [isJoining]);

  const applyDigitsString = (raw: string, startIndex: number) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) return;

    onClearError();
    const next = [...digits];
    let cursor = startIndex;

    for (const ch of clean) {
      if (cursor >= CODE_LENGTH) break;
      next[cursor] = ch;
      cursor += 1;
    }

    setDigits(next);
    const focusIndex = Math.min(cursor, CODE_LENGTH - 1);
    inputRefs.current[focusIndex]?.focus();
  };

  const handleChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    onClearError();

    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      applyDigitsString(clean, index);
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);

    if (index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      onClearError();
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
      event.preventDefault();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    const clean = pasted.replace(/\D/g, '');
    if (!clean) return;
    event.preventDefault();
    applyDigitsString(clean, 0);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isComplete || isJoining) return;
    void onJoin(joinedCode);
  };

  return (
    <main className="min-h-screen w-full bg-singdat-base text-ink-primary px-5 py-8 flex flex-col items-center justify-center">
      <section className="sd-panel-enter sd-surface rounded-3xl p-6 sm:p-8 w-full max-w-sm sm:max-w-md flex flex-col gap-6">
        {/* Logo SingDat cao cấp đồng nhất 100% với TV */}
        <div className="flex flex-col items-center text-center gap-2">
          <SingDatLogo size="lg" />
          <p className="text-mobile-body text-ink-secondary mt-0.5">
            Điều khiển &amp; chọn bài Karaoke từ điện thoại
          </p>
        </div>

        {/* Form nhập 6 chữ số */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2.5">
            <label
              htmlFor="room-digit-0"
              className="text-mobile-caption uppercase tracking-widest text-accent-primary text-center font-semibold"
            >
              Nhập mã phòng 6 chữ số trên TV
            </label>

            <div
              data-testid="room-code-inputs"
              className="grid grid-cols-6 gap-2"
            >
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  id={`room-digit-${idx}`}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  aria-label={`Chữ số thứ ${idx + 1}`}
                  value={digit}
                  disabled={isJoining}
                  onChange={(e) => handleChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  onPaste={handlePaste}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-14 w-full rounded-xl bg-[#122B38]/80 border-2 border-surface text-center text-[22px] font-extrabold text-accent-primary tabular-nums outline-none transition-transform duration-focus ease-focus focus:border-accent-primary focus:scale-[1.03] disabled:opacity-50"
                />
              ))}
            </div>
          </div>

          {error && (
            <div
              data-testid="join-error"
              role="alert"
              className="rounded-xl bg-accent-secondary/15 border border-accent-secondary px-4 py-3 text-mobile-body text-ink-primary text-center"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            data-testid="btn-join-room"
            disabled={!isComplete || isJoining}
            className="sd-focusable h-12 rounded-2xl bg-singdat-primary text-[#122B38] text-mobile-title font-extrabold shadow-focus-cyan disabled:opacity-40 disabled:pointer-events-none"
          >
            {isJoining ? 'Đang kết nối tới TV...' : 'Vào phòng'}
          </button>
        </form>

        <p className="text-mobile-caption text-ink-secondary text-center leading-relaxed">
          Mẹo: Bạn có thể quét trực tiếp mã QR ở góc phải màn hình TV SingDat để vào phòng ngay lập tức.
        </p>
      </section>
    </main>
  );
}
