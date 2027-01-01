//! Numeric OSC bundles. Match the address order and int32/float32 types used by the Python bridge.
use serde_json::{Value, json};
use std::net::UdpSocket;
fn padded(bytes: &mut Vec<u8>, s: &str) {
    bytes.extend(s.as_bytes());
    bytes.push(0);
    bytes.resize(bytes.len().next_multiple_of(4), 0);
}
pub fn bundle(id: usize, fields: &Value) -> Vec<u8> {
    let mut bytes = b"#bundle\0".to_vec();
    bytes.extend(1u64.to_be_bytes());
    for (name, v) in fields.as_object().expect("OSC fields") {
        if v.is_null() {
            continue;
        }
        let args = v
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or_else(|| std::slice::from_ref(v));
        let offset = bytes.len();
        bytes.extend([0; 4]);
        padded(&mut bytes, &format!("/move/{id}/{name}"));
        let mut types = String::from(",");
        for v in args {
            types.push(if v.is_f64() { 'f' } else { 'i' })
        }
        padded(&mut bytes, &types);
        for v in args {
            if let Some(i) = v.as_i64() {
                bytes.extend((i as i32).to_be_bytes())
            } else {
                bytes.extend((v.as_f64().expect("numeric OSC value") as f32).to_be_bytes())
            }
        }
        let size = (bytes.len() - offset - 4) as u32;
        bytes[offset..offset + 4].copy_from_slice(&size.to_be_bytes());
    }
    bytes
}
pub fn frame(data: &Value, calibrated: bool, hz: f64) -> Value {
    let mut v = json!({"connected":1,"idle":i32::from(data["idle"]==true),"hz":hz,"frame":data["frame"],
 "trigger":data["trigger"].as_f64().unwrap()/255.,"trigger_raw":data["trigger"],"battery":data["battery"],"calibrated":i32::from(calibrated)});
    v[if calibrated { "accel" } else { "accel_raw" }] = data["accel"].clone();
    v[if calibrated { "gyro" } else { "gyro_raw" }] = data["gyro"].clone();
    for key in ["mag", "quat"] {
        v[key] = data[key].clone()
    }
    let o = &data["optical"];
    let valid = o.is_object()
        && data["timestamp"]
            .as_f64()
            .zip(o["timestamp"].as_f64())
            .is_some_and(|(t, s)| (0.0..=0.1).contains(&(t - s)));
    let pose = valid && data["quat"].is_array();
    v["tracked"] = json!(i32::from(valid));
    v["pose_valid"] = json!(i32::from(pose));
    if valid {
        for key in ["position", "uv", "diameter"] {
            v[key] = o[key].clone()
        }
        v["optical_quality"] = o["quality"].clone();
        v["optical_age_ms"] =
            json!((data["timestamp"].as_f64().unwrap() - o["timestamp"].as_f64().unwrap()) * 1000.);
        if pose {
            v["pose_frame"] = data["frame"].clone();
            let mut both = o["position"].as_array().unwrap().clone();
            both.extend(data["quat"].as_array().unwrap().iter().cloned());
            v["pose"] = Value::Array(both);
        }
    }
    let tr = &data["tracking"];
    if tr.is_object() {
        v["gyro_bias_dps"] = tr["biasDps"].clone();
        v["still"] = json!(i32::from(tr["still"] == true));
        v["bias_ready"] = json!(i32::from(tr["ready"] == true));
        v["centers"] = tr["centers"].clone();
    }
    for (name, _) in crate::BUTTONS {
        v[format!("button/{name}")] = data["buttons"][name].clone();
    }
    v
}
pub struct Outlet {
    socket: UdpSocket,
    pub port: u16,
    pub sent: u64,
    pub error: String,
}
impl Outlet {
    pub fn new(port: u16) -> std::io::Result<Self> {
        let socket = UdpSocket::bind("127.0.0.1:0")?;
        socket.set_nonblocking(true)?;
        Ok(Self {
            socket,
            port,
            sent: 0,
            error: String::new(),
        })
    }
    pub fn send(&mut self, id: usize, v: &Value) {
        match self.socket.send_to(
            &bundle(id, v),
            std::net::SocketAddr::from(([127, 0, 0, 1], self.port)),
        ) {
            Ok(_) => {
                self.sent += 1;
                self.error.clear()
            }
            Err(e) => self.error = e.to_string(),
        }
    }
    pub fn status(&mut self, id: usize, usb: bool, live: bool) {
        let mut v = json!({"usb":i32::from(usb),"connected":i32::from(live)});
        if !live {
            for key in ["idle", "tracked", "pose_valid"] {
                v[key] = json!(0);
            }
        }
        self.send(id, &v)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn disconnect_bundle_arrives_only_at_selected_port() {
        let listener = UdpSocket::bind("127.0.0.1:0").unwrap();
        listener
            .set_read_timeout(Some(std::time::Duration::from_secs(1)))
            .unwrap();
        let mut output = Outlet::new(listener.local_addr().unwrap().port()).unwrap();
        output.status(1, false, false);
        let mut bytes = [0; 512];
        let n = listener.recv(&mut bytes).unwrap();
        let fields = json!({"usb":0,"connected":0,"idle":0,"tracked":0,"pose_valid":0});
        assert_eq!(&bytes[..n], bundle(1, &fields));
        assert_eq!(output.sent, 1);
    }
}
