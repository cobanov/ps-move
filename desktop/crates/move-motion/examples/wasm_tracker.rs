//! WASI reactor shared by browser play and recording replay. Input units are g and rad/s.
use move_motion::Tracker;
use std::cell::{Cell, RefCell};

thread_local! {
    static FILTER: RefCell<Tracker> = RefCell::new(Tracker::default());
    static RESULT: Cell<[f64;4]> = const { Cell::new([f64::NAN; 4]) };
}

#[unsafe(no_mangle)]
pub extern "C" fn update_report(
    t: f64,
    seq: u8,
    buttons: u32,
    ax: f64,
    ay: f64,
    az: f64,
    gx: f64,
    gy: f64,
    gz: f64,
    ax2: f64,
    ay2: f64,
    az2: f64,
    gx2: f64,
    gy2: f64,
    gz2: f64,
) {
    let samples = [
        [[ax, ay, az], [gx, gy, gz]],
        [[ax2, ay2, az2], [gx2, gy2, gz2]],
    ];
    let q = FILTER.with_borrow_mut(|filter| filter.update(t, seq, samples, buttons));
    RESULT.set(q);
}

#[unsafe(no_mangle)]
pub extern "C" fn component(index: usize) -> f64 {
    RESULT.get().get(index).copied().unwrap_or(f64::NAN)
}
