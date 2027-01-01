# macOS · ZCM1 compatibility log

**1 January 2027** · Apple Silicon Mac mini, arm64 · macOS 27.0.1 (26A434) · Bluetooth enabled, BCM_4388C2 PCIe · development base `dee2937`

| Step | Result | Evidence |
| --- | --- | --- |
| Host and compiler | Passed | macOS and Bluetooth inventory read. The [read-only probe](../../scripts/validation/macos_zcm1.c) compiled with Apple Clang, warnings treated as errors. |
| One PS3 ZCM1 over Mini-USB | Blocked | Zero matching HID devices at the time of the run. No wand was connected to the Mac for a positive test. |
| Feature report 0x04 | Untested | The probe only requests the report for one matching USB device. |
| Bluetooth pairing, first HID input and reconnect | Untested | No pairing write, PIN attempt or system configuration change. |
| Two Bluetooth wands, output, sleep and reboot | Untested | Keep direct macOS support experimental until physical tests pass. |

The [0.1.2 application and packaging report](macos-0.1.2.md) covers the later software-only checks. The hardware results above are unchanged.

## Read-only check

Run from the repository root on the Mac with a charged ZCM1 and a known data cable. Leave the other wand paired with Windows.

```sh
out="$(mktemp -d)"
clang -std=c11 -Wall -Wextra -Werror scripts/validation/macos_zcm1.c \
  -framework IOKit -framework CoreFoundation -o "$out/move-usb"
"$out/move-usb"
```

The probe matches Sony `054c:03d5` over USB, opens without exclusive access and checks the [16-byte feature report](https://github.com/thp/psmoveapi/blob/4.0.12/src/psmove.c#L926-L978). It never prints addresses or writes a report. Exit 0 means the report format was verified, 2 means zero or multiple matches, 3 means open failed and 4 means the report was unavailable or unexpected. Record the macOS permission prompt separately if one appears.

## Before a pairing trial

Changing the stored host can require pairing that wand with Windows again. Explain this consequence and agree which wand can move before attempting a write. Follow the [upstream pairing steps](https://psmoveapi.readthedocs.io/en/latest/pairing.html). Record the host write, readback, unplug, PS press, consent prompt and first real Bluetooth reports as separate outcomes. Stop at a PIN dialog or rejection. Keep the Bluetooth database, other devices and system security settings intact.

The upstream [macOS issue](https://github.com/thp/psmoveapi/issues/457) and [ZCM1 PIN report](https://github.com/thp/psmoveapi/pull/527) warrant testing each model separately. Confirm buttons and motion with USB disconnected, then RGB and rumble, a power cycle, sleep, reboot and two simultaneous streams. Finish by verifying reconnection on the intended host.
