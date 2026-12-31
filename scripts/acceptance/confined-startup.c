/* Run under the kernel sandbox. Verify denial before exec preserves the same PID. */
#include <arpa/inet.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
int main(int argc, char **argv) {
    if (argc < 3) return 120;
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return 121;
    struct sockaddr_in target = {0};
    target.sin_family = AF_INET;
    target.sin_port = htons((unsigned short)atoi(argv[1]));
    inet_pton(AF_INET, "127.0.0.1", &target.sin_addr);
    int result = connect(fd, (struct sockaddr *)&target, sizeof(target));
    int error = errno;
    close(fd);
    if (strcmp(argv[2], "--control") == 0) return result == 0 ? 0 : 122;
    if (result != -1 || (error != EPERM && error != EACCES)) return 123;
    fprintf(stderr, "[acceptance-confinement] pid=%d connect denied errno=%d before exec\n", getpid(), error);
    execv(argv[2], argv + 2);
    return 124;
}
