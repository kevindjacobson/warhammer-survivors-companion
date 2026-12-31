// Use the real publication and framing code, with stdout in place of the socket.
#include <stdio.h>
#include <sys/socket.h>
static ssize_t to_page(int socket, const void *data, size_t size, int flags) {
    (void)socket, (void)flags;
    return (ssize_t)fwrite(data, 1, size, stdout);
}
#define send to_page
#include "../main.c"
#undef send

jmp_buf crash;
static int timer = 1, flushed_locked;
ULONGLONG GetTickCount64(void) { return 1000; }
BOOL KillTimer(HWND window, UINT_PTR id) { return (void)window, (void)id, timer = 0, 1; }
BOOL WriteFile(HANDLE file, const void *data, DWORD size, DWORD *written, void *unused) {
    return (void)file, (void)data, (void)unused, *written = size, 1;
}
// The slow part of the log: nobody who needs a lock may be kept waiting.
BOOL FlushFileBuffers(HANDLE file) {
    (void)file;
    if (pthread_mutex_trylock(&lock) || pthread_mutex_trylock(&log_lock)) flushed_locked = 1;
    else pthread_mutex_unlock(&lock), pthread_mutex_unlock(&log_lock);
    return 1;
}
