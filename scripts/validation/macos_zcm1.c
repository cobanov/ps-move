// Read-only ZCM1 USB probe. No Bluetooth discovery, pairing, HID output or serial logging.
// clang -Wall -Wextra macos_zcm1.c -framework IOKit -framework CoreFoundation -o /tmp/move-usb
#include <CoreFoundation/CoreFoundation.h>
#include <IOKit/hid/IOHIDManager.h>
#include <stdint.h>
#include <stdio.h>

static int inspect(IOHIDDeviceRef device) {
    IOReturn status = IOHIDDeviceOpen(device, kIOHIDOptionsTypeNone);
    if (status != kIOReturnSuccess) {
        printf("ZCM1 USB open failed (0x%08x)\n", (unsigned)status);
        return 3;
    }
    // PS Move API 4.0.12, _psmove_read_btaddrs. Both addresses stay in this stack frame.
    uint8_t report[16] = { 0x04 };
    CFIndex size = sizeof report;
    status = IOHIDDeviceGetReport(device, kIOHIDReportTypeFeature, 0x04, report, &size);
    IOHIDDeviceClose(device, kIOHIDOptionsTypeNone);
    if (status != kIOReturnSuccess || size != 16 || report[0] != 0x04) {
        printf("ZCM1 USB feature 04 unverified (status=0x%08x bytes=%ld)\n",
               (unsigned)status, (long)size);
        return 4;
    }
    printf("ZCM1 USB feature 04 read (%ld bytes)\n", (long)size);
    return 0;
}

int main(void) {
    IOHIDManagerRef manager = IOHIDManagerCreate(kCFAllocatorDefault, kIOHIDOptionsTypeNone);
    if (!manager) return 1;
    const int vid = 0x054c, pid = 0x03d5;
    CFNumberRef sony = CFNumberCreate(NULL, kCFNumberIntType, &vid);
    CFNumberRef zcm1 = CFNumberCreate(NULL, kCFNumberIntType, &pid);
    const void *keys[] = { CFSTR(kIOHIDVendorIDKey), CFSTR(kIOHIDProductIDKey),
                           CFSTR(kIOHIDTransportKey) };
    const void *values[] = { sony, zcm1, CFSTR("USB") };
    CFDictionaryRef match = CFDictionaryCreate(NULL, keys, values, 3,
        &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
    IOHIDManagerSetDeviceMatching(manager, match);
    CFSetRef devices = IOHIDManagerCopyDevices(manager);
    CFIndex count = devices ? CFSetGetCount(devices) : 0;
    printf("Matching ZCM1 USB HID devices: %ld\n", (long)count);
    // Exactly one match keeps the test unambiguous and avoids opening the other wand.
    int result = 2;
    if (count == 1) {
        const void *device = NULL;
        CFSetGetValues(devices, &device);
        result = inspect((IOHIDDeviceRef)device);
    }
    if (devices) CFRelease(devices);
    CFRelease(match);
    CFRelease(zcm1);
    CFRelease(sony);
    CFRelease(manager);
    return result;
}
