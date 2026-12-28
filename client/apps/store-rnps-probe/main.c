/* One-shot, read-only capture of both PlayStation Store RNPS bundles.
 * Reads system and OTA files, decrypts their in-memory copies through /dev/rnps,
 * and writes only to /data/KfcStoreRnpsProbe/.
 */
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <unistd.h>
#include "../kfc-shop/native/self-updater/self_update_sha256.h"

#define SYSTEM_BUNDLE "/system_ex/rnps/apps/NPXS40047/application.ps.bundle"
#define OTA_BUNDLE "/mnt/rnps/apps/NPXS40047/application.ps.bundle"
#define OUTPUT_DIR "/data/KfcStoreRnpsProbe"
#define MAX_BUNDLE_BYTES (32u * 1024u * 1024u)
#define RNPS_DECRYPT_IOCTL 0xC0105203UL

struct rnps_decrypt_args {
    void *buffer;
    int32_t size;
    int32_t error;
};

struct store_kernel_sw_version {
    uint64_t pad0;
    char version_str[0x1c];
    uint32_t version;
    uint64_t pad1;
};
int sceKernelGetProsperoSystemSwVersion(struct store_kernel_sw_version *version);

static const char *firmware_version(void)
{
    static struct store_kernel_sw_version version;
    if (sceKernelGetProsperoSystemSwVersion(&version) != 0)
        return "unknown";
    size_t length = 0;
    while (length < sizeof(version.version_str) && version.version_str[length]) {
        char ch = version.version_str[length];
        if (!((ch >= '0' && ch <= '9') || ch == '.'))
            return "unknown";
        ++length;
    }
    return length && length < sizeof(version.version_str) ?
        version.version_str : "unknown";
}

static uint32_t read_u32le(const unsigned char *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static int read_all(int fd, unsigned char *buffer, size_t size)
{
    size_t done = 0;
    while (done < size) {
        ssize_t count = read(fd, buffer + done, size - done);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) return -1;
        done += (size_t)count;
    }
    return 0;
}

static int write_all(int fd, const unsigned char *buffer, size_t size)
{
    size_t done = 0;
    while (done < size) {
        ssize_t count = write(fd, buffer + done, size - done);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) return -1;
        done += (size_t)count;
    }
    return 0;
}

static int fail(FILE *log, const char *label, const char *step, int detail)
{
    fprintf(log, "%s %s: %d\n", label, step, detail);
    fflush(log);
    fprintf(stderr, "%s %s: %d\n", label, step, detail);
    return 1;
}

static int capture(FILE *log, int output_dir, const char *label,
                   const char *input_path, int optional)
{
    int input = open(input_path, O_RDONLY);
    if (input < 0) {
        if (optional && errno == ENOENT) {
            fprintf(log, "%s bundle absent\n", label);
            return 0;
        }
        return fail(log, label, "open bundle failed", errno);
    }
    struct stat statbuf;
    if (fstat(input, &statbuf) != 0) {
        int status = fail(log, label, "bundle stat failed", errno);
        close(input);
        return status;
    }
    if (statbuf.st_size <= 0 || (uint64_t)statbuf.st_size > MAX_BUNDLE_BYTES ||
        statbuf.st_size > INT_MAX) {
        close(input);
        return fail(log, label, "bundle size invalid", 0);
    }
    size_t size = (size_t)statbuf.st_size;
    unsigned char *buffer = malloc(size);
    if (!buffer) {
        int status = fail(log, label, "bundle allocation failed", errno);
        close(input);
        return status;
    }
    if (read_all(input, buffer, size) != 0) {
        int status = fail(log, label, "bundle read failed", errno);
        close(input);
        free(buffer);
        return status;
    }
    close(input);

    int device = open("/dev/rnps", O_RDWR);
    if (device < 0) {
        int status = fail(log, label, "open /dev/rnps failed", errno);
        free(buffer);
        return status;
    }
    struct rnps_decrypt_args args = {buffer, (int32_t)size, INT32_MIN};
    int result = ioctl(device, RNPS_DECRYPT_IOCTL, &args);
    int saved_errno = errno;
    close(device);
    if (result != 0 || args.error != 0) {
        int status = fail(log, label, "RNPS decrypt failed",
                          result != 0 ? saved_errno : args.error);
        free(buffer);
        return status;
    }

    if (size < 0x28 || memcmp(buffer, "RNPSHEDR", 8) != 0) {
        int status = fail(log, label, "decrypted RNPS header missing", 0);
        free(buffer);
        return status;
    }
    size_t offset = read_u32le(buffer + 0x1c);
    size_t plain = read_u32le(buffer + 0x24);
    if (offset < 0x28 || offset >= size || plain == 0 || plain > size - offset) {
        int status = fail(log, label, "decrypted payload bounds invalid", 0);
        free(buffer);
        return status;
    }
    static const unsigned char hermes_magic[8] =
        {0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f};
    static const unsigned char ram_magic[4] = {0xe5, 0xd1, 0x0b, 0xfb};
    const char *extension = ".js";
    if (plain >= sizeof(hermes_magic) &&
        memcmp(buffer + offset, hermes_magic, sizeof(hermes_magic)) == 0)
        extension = ".hbc";
    else if (plain >= sizeof(ram_magic) &&
             memcmp(buffer + offset, ram_magic, sizeof(ram_magic)) == 0)
        extension = ".rambundle";

    char output_name[64];
    int length = snprintf(output_name, sizeof(output_name),
                          "NPXS40047-%s%s", label, extension);
    if (length < 0 || (size_t)length >= sizeof(output_name)) {
        free(buffer);
        return fail(log, label, "output name invalid", 0);
    }
    int output = openat(output_dir, output_name,
                        O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0644);
    if (output < 0) {
        int status = fail(log, label, "output exists or cannot open", errno);
        free(buffer);
        return status;
    }
    if (write_all(output, buffer + offset, plain) != 0 || fsync(output) != 0) {
        int write_errno = errno;
        close(output);
        unlinkat(output_dir, output_name, 0);
        int status = fail(log, label, "payload write failed", write_errno);
        free(buffer);
        return status;
    }
    close(output);
    self_update_sha256 hash;
    unsigned char digest[32];
    char hex[65];
    self_update_sha256_start(&hash);
    self_update_sha256_add(&hash, buffer + offset, plain);
    self_update_sha256_finish(&hash, digest);
    self_update_sha256_hex(digest, hex);
    free(buffer);
    fprintf(log, "%s saved %s/%s bytes=%zu sha256=%s\n",
            label, OUTPUT_DIR, output_name, plain, hex);
    fflush(log);
    printf("Saved %s/%s (%zu bytes)\n", OUTPUT_DIR, output_name, plain);
    return 0;
}

int main(void)
{
    if (mkdir(OUTPUT_DIR, 0755) != 0 && errno != EEXIST) {
        fprintf(stderr, "output directory: %d\n", errno);
        return 1;
    }
    int output_dir = open(OUTPUT_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
    struct stat output_stat;
    if (output_dir < 0 || fstat(output_dir, &output_stat) != 0 ||
        !S_ISDIR(output_stat.st_mode)) {
        fprintf(stderr, "output directory is not a real directory: %d\n",
                errno);
        if (output_dir >= 0) close(output_dir);
        return 1;
    }
    int log_fd = openat(output_dir, "result.txt",
                        O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0644);
    if (log_fd < 0) {
        fprintf(stderr, "result log already exists or cannot open: %d\n", errno);
        close(output_dir);
        return 1;
    }
    FILE *log = fdopen(log_fd, "w");
    if (!log) {
        fprintf(stderr, "result log: %d\n", errno);
        close(log_fd);
        unlinkat(output_dir, "result.txt", 0);
        close(output_dir);
        return 1;
    }
    fprintf(log, "report_version=1\nfirmware_version=%s\n",
            firmware_version());
    int errors = 0;
    errors += capture(log, output_dir, "system", SYSTEM_BUNDLE, 0);
    errors += capture(log, output_dir, "ota", OTA_BUNDLE, 1);
    fclose(log);
    close(output_dir);
    return errors ? 1 : 0;
}
