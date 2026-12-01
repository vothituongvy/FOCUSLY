import { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useNavigation } from '@react-navigation/native';

/**
 * Khi `active` (vd. đang mở một trò chơi): nút Back của Android và mũi tên quay lại trên
 * thanh tiêu đề sẽ gọi `close()` (về danh sách) thay vì thoát khỏi màn hình.
 * Dùng thay cho nút "← Quay lại" riêng trong từng trò.
 */
export function useBackToClose(active: boolean, close: () => void) {
  const nav = useNavigation();
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    const off = nav.addListener('beforeRemove', (e) => {
      e.preventDefault();
      close();
    });
    return () => {
      sub.remove();
      off();
    };
  }, [active, close, nav]);
}
