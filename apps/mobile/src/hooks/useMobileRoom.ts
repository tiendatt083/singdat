import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  MOTION,
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ControlCommandPayload,
  type RoomState,
  type ServerToClientEvents,
  type Song,
} from '@singdat/shared';
import { getServerBaseUrl, pingServerHealth } from '../services/mobileApi';
import {
  clearSessionRoomCode,
  detectMobileDeviceName,
  getOrCreateMobileClientId,
  isValidRoomCode,
  navigateToRoomPath,
  parseRoomCodeFromLocation,
  readSessionRoomCode,
  saveSessionRoomCode,
} from '../utils/routing';

export type MobileConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export interface MobileToast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'priority' | 'warning';
}

type MobileSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let toastCounter = 0;

export function useMobileRoom() {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<MobileConnectionStatus>('idle');
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [toast, setToast] = useState<MobileToast | null>(null);

  const socketRef = useRef<MobileSocket | null>(null);
  const activeRoomRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const clientIdRef = useRef<string>(getOrCreateMobileClientId());
  const deviceNameRef = useRef<string>(detectMobileDeviceName());

  const showToast = useCallback(
    (message: string, tone: MobileToast['tone'] = 'success') => {
      toastCounter += 1;
      const id = toastCounter;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id, message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
        toastTimerRef.current = null;
      }, MOTION.toast.autoHideMs);
    },
    [],
  );

  const ensureSocket = useCallback((): MobileSocket => {
    if (socketRef.current) {
      return socketRef.current;
    }

    const socket: MobileSocket = io(getServerBaseUrl(), {
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 8000,
      timeout: 7000,
    });

    socket.on('connect', () => {
      const targetCode = activeRoomRef.current;
      if (targetCode) {
        socket.emit(
          SOCKET_EVENTS.ROOM_JOIN,
          {
            roomCode: targetCode,
            clientName: deviceNameRef.current,
            clientId: clientIdRef.current,
          },
          (ack) => {
            if (ack?.ok) {
              setRoomState(ack.data.state);
              setConnectionStatus('connected');
              setJoinError(null);
            } else {
              setConnectionStatus('idle');
              setRoomCode(null);
              setRoomState(null);
              activeRoomRef.current = null;
              clearSessionRoomCode();
              navigateToRoomPath(null);
              setJoinError(
                ack?.error.message ||
                  'Phòng karaoke đã đóng. Vui lòng nhập mã phòng mới trên TV.',
              );
            }
          },
        );
      }
    });

    socket.on('disconnect', () => {
      if (activeRoomRef.current) {
        setConnectionStatus('reconnecting');
      } else {
        setConnectionStatus('idle');
      }
    });

    socket.on('connect_error', () => {
      if (activeRoomRef.current) {
        setConnectionStatus('reconnecting');
      }
    });

    socket.on(SOCKET_EVENTS.STATE_SYNC, (payload) => {
      setRoomState(payload.state);
    });

    socketRef.current = socket;
    return socket;
  }, []);

  const joinRoom = useCallback(
    async (rawCode: string, options?: { silentUrlUpdate?: boolean }) => {
      const cleaned = rawCode.replace(/\D/g, '').slice(0, 6);
      if (!isValidRoomCode(cleaned)) {
        setJoinError('Vui lòng nhập đủ 6 chữ số hiển thị trên màn hình TV.');
        return false;
      }

      setIsJoining(true);
      setJoinError(null);
      setConnectionStatus('connecting');

      void pingServerHealth();
      const socket = ensureSocket();

      const waitConnected = () =>
        new Promise<void>((resolve, reject) => {
          if (socket.connected) {
            resolve();
            return;
          }

          const timer = window.setTimeout(() => {
            cleanup();
            reject(
              new Error(
                'Không thể kết nối máy chủ SingDat. Hãy kiểm tra Wi-Fi hoặc đảm bảo TV đã bật.',
              ),
            );
          }, 8000);

          const onConnect = () => {
            cleanup();
            resolve();
          };
          const onError = () => {
            // Chờ hết timeout hoặc retry tự động để hỗ trợ server Render vừa thức dậy
          };
          const cleanup = () => {
            window.clearTimeout(timer);
            socket.off('connect', onConnect);
            socket.off('connect_error', onError);
          };

          socket.on('connect', onConnect);
          socket.on('connect_error', onError);
          socket.connect();
        });

      try {
        await waitConnected();

        const ack = await new Promise<
          Parameters<NonNullable<Parameters<ClientToServerEvents['room:join']>[1]>>[0]
        >((resolve, reject) => {
          const timer = window.setTimeout(() => {
            reject(new Error('Hết thời gian phản hồi khi vào phòng. Vui lòng thử lại.'));
          }, 7000);

          socket.emit(
            SOCKET_EVENTS.ROOM_JOIN,
            {
              roomCode: cleaned,
              clientName: deviceNameRef.current,
              clientId: clientIdRef.current,
            },
            (response) => {
              window.clearTimeout(timer);
              resolve(response);
            },
          );
        });

        if (!ack.ok) {
          setConnectionStatus('idle');
          setJoinError(ack.error.message);
          return false;
        }

        activeRoomRef.current = ack.data.roomCode;
        setRoomCode(ack.data.roomCode);
        setRoomState(ack.data.state);
        setConnectionStatus('connected');
        setJoinError(null);
        saveSessionRoomCode(ack.data.roomCode);

        if (!options?.silentUrlUpdate) {
          navigateToRoomPath(ack.data.roomCode);
        }

        showToast(`Đã kết nối phòng ${ack.data.roomCode}`, 'success');
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Không thể kết nối vào phòng. Vui lòng thử lại.';
        setConnectionStatus('idle');
        setJoinError(message);
        return false;
      } finally {
        setIsJoining(false);
      }
    },
    [ensureSocket, showToast],
  );

  const leaveRoom = useCallback(() => {
    activeRoomRef.current = null;
    clearSessionRoomCode();
    setRoomCode(null);
    setRoomState(null);
    setJoinError(null);
    setConnectionStatus('idle');
    navigateToRoomPath(null);

    if (socketRef.current) {
      socketRef.current.disconnect();
    }
  }, []);

  const sendAddSong = useCallback(
    (song: Song, priority: boolean = false) => {
      const code = activeRoomRef.current;
      const socket = socketRef.current;
      if (!code || !socket?.connected) {
        showToast('Đang mất kết nối tới TV, vui lòng đợi giây lát...', 'warning');
        return;
      }

      socket.emit(
        SOCKET_EVENTS.CMD_QUEUE,
        {
          roomCode: code,
          action: 'add',
          song,
          addedBy: deviceNameRef.current,
          priority,
        },
        (ack) => {
          if (ack?.ok) {
            showToast(
              priority ? `Đã ưu tiên: ${song.title}` : `Đã chọn: ${song.title}`,
              priority ? 'priority' : 'success',
            );
          } else if (ack && !ack.ok) {
            showToast(ack.error.message, 'warning');
          }
        },
      );
    },
    [showToast],
  );

  const sendPrioritizeQueueItem = useCallback(
    (queueId: string, title?: string) => {
      const code = activeRoomRef.current;
      const socket = socketRef.current;
      if (!code || !socket?.connected) {
        showToast('Đang mất kết nối tới TV.', 'warning');
        return;
      }

      socket.emit(
        SOCKET_EVENTS.CMD_QUEUE,
        {
          roomCode: code,
          action: 'prioritize',
          queueId,
        },
        (ack) => {
          if (ack?.ok) {
            showToast(
              title ? `Đã đẩy ưu tiên: ${title}` : 'Đã đẩy bài lên ưu tiên',
              'priority',
            );
          } else if (ack && !ack.ok) {
            showToast(ack.error.message, 'warning');
          }
        },
      );
    },
    [showToast],
  );

  const sendPlayNowQueueItem = useCallback(
    (queueId: string, title?: string) => {
      const code = activeRoomRef.current;
      const socket = socketRef.current;
      if (!code || !socket?.connected) {
        showToast('Đang mất kết nối tới TV.', 'warning');
        return;
      }

      socket.emit(
        SOCKET_EVENTS.CMD_QUEUE,
        {
          roomCode: code,
          action: 'play_now',
          queueId,
        },
        (ack) => {
          if (ack?.ok) {
            showToast(
              title ? `Đang phát: ${title}` : 'Đang phát bài ngay',
              'success',
            );
          } else if (ack && !ack.ok) {
            showToast(ack.error.message, 'warning');
          }
        },
      );
    },
    [showToast],
  );

  const sendMoveQueueItem = useCallback(
    (queueId: string, toIndex: number) => {
      const code = activeRoomRef.current;
      const socket = socketRef.current;
      if (!code || !socket?.connected) {
        showToast('Đang mất kết nối tới TV.', 'warning');
        return;
      }

      socket.emit(SOCKET_EVENTS.CMD_QUEUE, {
        roomCode: code,
        action: 'move',
        queueId,
        toIndex,
      });
    },
    [showToast],
  );

  const sendRemoveQueueItem = useCallback(
    (queueId: string, title?: string) => {
      const code = activeRoomRef.current;
      const socket = socketRef.current;
      if (!code || !socket?.connected) {
        showToast('Đang mất kết nối tới TV.', 'warning');
        return;
      }

      socket.emit(
        SOCKET_EVENTS.CMD_QUEUE,
        {
          roomCode: code,
          action: 'remove',
          queueId,
        },
        (ack) => {
          if (ack?.ok) {
            showToast(title ? `Đã xóa: ${title}` : 'Đã xóa bài khỏi danh sách', 'info');
          } else if (ack && !ack.ok) {
            showToast(ack.error.message, 'warning');
          }
        },
      );
    },
    [showToast],
  );

  const sendControl = useCallback(
    (
      action:
        | 'vol_down'
        | 'toggle_play'
        | 'vol_up'
        | 'replay'
        | 'next'
        | 'toggle_fullscreen',
    ) => {
      const code = activeRoomRef.current;
      const socket = socketRef.current;
      if (!code || !socket?.connected) {
        showToast('Đang mất kết nối tới TV.', 'warning');
        return;
      }

      const payload: ControlCommandPayload = {
        roomCode: code,
        action,
      };

      socket.emit(SOCKET_EVENTS.CMD_CONTROL, payload, (ack) => {
        if (ack && !ack.ok) {
          showToast(ack.error.message, 'warning');
        }
      });
    },
    [showToast],
  );

  // Tự động vào phòng từ URL QR `/room/482915` hoặc khôi phục từ sessionStorage
  useEffect(() => {
    const urlCode = parseRoomCodeFromLocation();
    const savedCode = readSessionRoomCode();
    const initialCode = urlCode ?? savedCode;

    if (initialCode) {
      void joinRoom(initialCode, { silentUrlUpdate: Boolean(urlCode) });
    }

    const handlePopState = () => {
      const codeFromUrl = parseRoomCodeFromLocation();
      if (codeFromUrl && codeFromUrl !== activeRoomRef.current) {
        void joinRoom(codeFromUrl, { silentUrlUpdate: true });
      } else if (!codeFromUrl && activeRoomRef.current) {
        leaveRoom();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeRoomRef.current) {
        const socket = socketRef.current;
        if (socket && !socket.connected) {
          setConnectionStatus('reconnecting');
          socket.connect();
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [joinRoom, leaveRoom]);

  return {
    roomCode,
    roomState,
    connectionStatus,
    isJoining,
    joinError,
    toast,
    setJoinError,
    joinRoom,
    leaveRoom,
    sendAddSong,
    sendPrioritizeQueueItem,
    sendPlayNowQueueItem,
    sendMoveQueueItem,
    sendRemoveQueueItem,
    sendControl,
    showToast,
  };
}
