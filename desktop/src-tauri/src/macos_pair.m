// Setup is only entered by the menu. Never register a device in the system
// pairing database, reset a radio or request administrative privileges.
#import <AppKit/AppKit.h>
#import <IOBluetooth/IOBluetooth.h>
#import <IOKit/hid/IOHIDManager.h>
#include <string.h>

static void notice(NSString *text) {
    NSAlert *alert = [NSAlert new];
    alert.messageText = @"Move Studio";
    alert.informativeText = text;
    [alert addButtonWithTitle:@"Tamam"];
    [alert runModal];
}

void move_mac_error(const char *text) {
    @autoreleasepool {
        NSString *copy = [NSString stringWithUTF8String:text] ?: @"Move Studio başlatılamadı.";
        if ([NSThread isMainThread]) notice(copy);
        else dispatch_async(dispatch_get_main_queue(), ^{ notice(copy); });
    }
}

static BOOL hostAddress(uint8_t address[6]) {
    IOBluetoothHostController *radio = [IOBluetoothHostController defaultController];
    if (!radio || radio.powerState != kBluetoothHCIPowerStateON) return NO;
    NSString *raw = [[radio addressAsString] stringByReplacingOccurrencesOfString:@"-" withString:@":"];
    NSArray<NSString *> *parts = [raw componentsSeparatedByString:@":"];
    if (parts.count != 6) return NO;
    for (int i = 0; i < 6; i++) {
        NSString *part = parts[5 - i];
        unsigned value;
        NSScanner *scan = [NSScanner scannerWithString:part];
        scan.charactersToBeSkipped = nil;
        if (part.length != 2 || ![scan scanHexInt:&value] || !scan.isAtEnd || value > 255) return NO;
        address[i] = (uint8_t)value;
    }
    const uint8_t empty[6] = {0}, invalid[6] = {255,255,255,255,255,255}, hidden[6] = {0,0,0,0,0,2};
    return memcmp(address, empty, 6) && memcmp(address, invalid, 6) && memcmp(address, hidden, 6);
}

static BOOL readTarget(IOHIDDeviceRef device, uint8_t report[16]) {
    CFIndex length = 16;
    report[0] = 4;
    const uint8_t empty[6] = {0};
    return IOHIDDeviceGetReport(device, kIOHIDReportTypeFeature, 4, report, &length)
        == kIOReturnSuccess && length == 16 && report[0] == 4 && memcmp(report + 1, empty, 6);
}

static IOHIDDeviceRef singleUSB(void) CF_RETURNS_RETAINED;
static IOHIDDeviceRef singleUSB(void) {
    IOHIDManagerRef manager = IOHIDManagerCreate(kCFAllocatorDefault, kIOHIDOptionsTypeNone);
    if (!manager) return NULL;
    NSDictionary *filter = @{ @kIOHIDVendorIDKey: @0x054c, @kIOHIDProductIDKey: @0x03d5,
        @kIOHIDTransportKey: @"USB" };
    IOHIDManagerSetDeviceMatching(manager, (__bridge CFDictionaryRef)filter);
    CFSetRef devices = IOHIDManagerCopyDevices(manager);
    IOHIDDeviceRef device = NULL;
    if (devices && CFSetGetCount(devices) == 1) {
        const void *value = NULL;
        CFSetGetValues(devices, &value);
        device = (IOHIDDeviceRef)CFRetain(value);
    }
    if (devices) CFRelease(devices);
    CFRelease(manager);
    return device;
}

static BOOL inspect(uint8_t before[16]) {
    IOHIDDeviceRef device = singleUSB();
    if (!device) return NO;
    BOOL ok = IOHIDDeviceOpen(device, kIOHIDOptionsTypeNone) == kIOReturnSuccess;
    if (ok) {
        ok = readTarget(device, before);
        IOHIDDeviceClose(device, kIOHIDOptionsTypeNone);
    }
    CFRelease(device);
    return ok;
}

static BOOL saveTarget(const uint8_t before[16], const uint8_t host[6]) {
    uint8_t currentHost[6], current[16] = {0}, request[23] = {5}, after[16] = {0};
    if (!hostAddress(currentHost) || memcmp(currentHost, host, 6)) return NO;
    IOHIDDeviceRef device = singleUSB();
    if (!device) return NO;
    BOOL ok = NO;
    if (IOHIDDeviceOpen(device, kIOHIDOptionsTypeNone) == kIOReturnSuccess) {
        // Confirm the wand, previous target and host still match the consent dialog.
        if (readTarget(device, current) && !memcmp(before + 1, current + 1, 6)
            && !memcmp(before + 10, current + 10, 6)) {
            memcpy(request + 1, host, 6);
            ok = IOHIDDeviceSetReport(device, kIOHIDReportTypeFeature, 5, request, sizeof request)
                == kIOReturnSuccess && readTarget(device, after)
                && !memcmp(before + 1, after + 1, 6) && !memcmp(after + 10, host, 6);
        }
        IOHIDDeviceClose(device, kIOHIDOptionsTypeNone);
    }
    CFRelease(device);
    return ok;
}

void move_mac_setup(uint8_t *target) {
    @autoreleasepool {
        uint8_t host[6], before[16] = {0};
        if (!inspect(before)) {
            notice(@"Tek bir PS3 Move (ZCM1) kolunu Mini-USB veri kablosuyla bağla. USB bilgisi okunamadı. Hedef değiştirilmedi.");
            return;
        }
        if (!hostAddress(host)) {
            notice(@"Mac’in Bluetooth adresi okunamadı. Bluetooth’u ve Move Studio erişim iznini kontrol et. Hedef değiştirilmedi.");
            return;
        }
        if (memcmp(before + 10, host, 6)) {
            NSAlert *alert = [NSAlert new];
            alert.messageText = @"Kolun Bluetooth hedefini bu Mac olarak değiştir?";
            alert.informativeText = @"Bu deneysel adım yalnızca USB’deki kolu değiştirir. Windows’a veya PS3’e dönmek için kolu tekrar eşleştirmen gerekir. macOS bağlantıyı reddedebilir.";
            [alert addButtonWithTitle:@"Vazgeç"];
            [alert addButtonWithTitle:@"Bu Mac’i kullan"];
            if ([alert runModal] != NSAlertSecondButtonReturn) return;
            if (!saveTarget(before, host)) {
                notice(@"Hedef doğrulanamadı. Tekrar denemeden önce kolu ve USB kablosunu kontrol et.");
                return;
            }
        }
        memcpy(target, before + 1, 6);
        notice(@"Kolda bu Mac’in hedef adresi doğrulandı. Tamam’a bas, USB’yi çıkarıp PS’ye kısa bas. macOS bağlantı isteği gösterirse onayla. Move Studio bu koldan 12 saniye boyunca veri bekleyecek.");
    }
}
