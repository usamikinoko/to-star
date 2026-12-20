#[cfg(target_os = "windows")]
const CF_UNICODETEXT: u32 = 13;

#[cfg(target_os = "windows")]
mod native {
    use super::CF_UNICODETEXT;
    use std::time::Duration;
    use windows_sys::Win32::Foundation::{GlobalFree, HANDLE};
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{
        GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalUnlock,
    };

    struct ClipboardGuard;

    impl Drop for ClipboardGuard {
        fn drop(&mut self) {
            unsafe {
                CloseClipboard();
            }
        }
    }

    fn open_clipboard() -> Result<ClipboardGuard, String> {
        for _ in 0..5 {
            if unsafe { OpenClipboard(std::ptr::null_mut()) } != 0 {
                return Ok(ClipboardGuard);
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        Err("无法打开剪贴板".to_string())
    }

    pub fn write_text(text: &str) -> Result<(), String> {
        let _guard = open_clipboard()?;
        let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let bytes = wide.len() * std::mem::size_of::<u16>();

        unsafe {
            let handle = GlobalAlloc(GMEM_MOVEABLE, bytes);

            if handle.is_null() {
                return Err("分配剪贴板内存失败".to_string());
            }

            let ptr = GlobalLock(handle);

            if ptr.is_null() {
                GlobalFree(handle);
                return Err("锁定剪贴板内存失败".to_string());
            }

            std::ptr::copy_nonoverlapping(wide.as_ptr() as *const u8, ptr as *mut u8, bytes);
            GlobalUnlock(handle);

            if EmptyClipboard() == 0 {
                GlobalFree(handle);
                return Err("清空剪贴板失败".to_string());
            }

            if SetClipboardData(CF_UNICODETEXT, handle).is_null() {
                GlobalFree(handle);
                return Err("写入剪贴板失败".to_string());
            }
        }

        Ok(())
    }

    pub fn read_text() -> Result<String, String> {
        unsafe {
            let _guard = open_clipboard()?;
            let handle: HANDLE = GetClipboardData(CF_UNICODETEXT);

            if handle.is_null() {
                return Ok(String::new());
            }

            let ptr = GlobalLock(handle) as *const u16;

            if ptr.is_null() {
                return Err("锁定剪贴板内存失败".to_string());
            }

            let mut len = 0usize;

            while len < 10_000_000 && *ptr.add(len) != 0 {
                len += 1;
            }

            let text = String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len));
            GlobalUnlock(handle);
            Ok(text)
        }
    }
}

#[cfg(target_os = "windows")]
use native::{read_text, write_text};

#[tauri::command]
pub fn clipboard_write(text: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        return write_text(&text);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = text;
        Err("当前平台不支持原生剪贴板".to_string())
    }
}

#[tauri::command]
pub fn clipboard_read() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        return read_text();
    }

    #[cfg(not(target_os = "windows"))]
    {
        Err("当前平台不支持原生剪贴板".to_string())
    }
}
