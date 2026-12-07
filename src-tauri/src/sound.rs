//! Flip sounds, played by the app itself through the PulseAudio API (PipeWire's pulse server on current
//! desktops) so they can go to one chosen output, and to nothing else while that output is gone.
//!
//! The page synthesizes every sound (src/flipVoices.js) and hands over the samples with how far ahead they
//! should be heard; this side mixes them into one stream that stays open while sound is on, so an HDMI
//! output never has to wake up for a tick. libpulse is opened at run time: without it the commands fail
//! and the page plays the same sounds through Web Audio instead.

use libloading::Library;
use std::collections::VecDeque;
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;

/// Samples per second of everything the page sends.
pub const RATE: u32 = 48_000;
const CHANNELS: usize = 2;
const FRAME_BYTES: usize = CHANNELS * 4; // float32 stereo
/// How far ahead the stream is kept filled, and how much it asks for at a time.
const AHEAD_MS: u32 = 80;
const REQUEST_MS: u32 = 20;
/// A lost output is looked for again when outputs change, and at least this often.
const RETRY: Duration = Duration::from_secs(10);
const WAIT: Duration = Duration::from_secs(2);

// ---- libpulse ABI (pulse/def.h, sample.h, channelmap.h, volume.h, introspect.h) ----

#[repr(C)]
struct SampleSpec {
    format: c_int,
    rate: u32,
    channels: u8,
}

#[repr(C)]
struct BufferAttr {
    maxlength: u32,
    tlength: u32,
    prebuf: u32,
    minreq: u32,
    fragsize: u32,
}

#[repr(C)]
struct ChannelMap {
    channels: u8,
    map: [c_int; 32],
}

#[repr(C)]
struct CVolume {
    channels: u8,
    values: [u32; 32],
}

/// The leading fields of pa_sink_info, through its property list; nothing after it is read.
#[repr(C)]
struct SinkInfo {
    name: *const c_char,
    index: u32,
    description: *const c_char,
    sample_spec: SampleSpec,
    channel_map: ChannelMap,
    owner_module: u32,
    volume: CVolume,
    mute: c_int,
    monitor_source: u32,
    monitor_source_name: *const c_char,
    latency: u64,
    driver: *const c_char,
    flags: c_int,
    proplist: *const c_void,
}

/// The leading fields of pa_server_info, through the default sink.
#[repr(C)]
struct ServerInfo {
    user_name: *const c_char,
    host_name: *const c_char,
    server_version: *const c_char,
    server_name: *const c_char,
    sample_spec: SampleSpec,
    default_sink_name: *const c_char,
}

type Obj = *mut c_void;
type SinkInfoCb = unsafe extern "C" fn(Obj, *const SinkInfo, c_int, Obj);
type ServerInfoCb = unsafe extern "C" fn(Obj, *const ServerInfo, Obj);
type SubscribeCb = unsafe extern "C" fn(Obj, c_int, u32, Obj);
type SuccessCb = unsafe extern "C" fn(Obj, c_int, Obj);
type WriteCb = unsafe extern "C" fn(Obj, usize, Obj);
type FreeCb = unsafe extern "C" fn(Obj);

const SAMPLE_FLOAT32LE: c_int = 5;
const CONTEXT_NOAUTOSPAWN: c_int = 1;
const CONTEXT_READY: c_int = 4;
const CONTEXT_FAILED: c_int = 5;
const CONTEXT_TERMINATED: c_int = 6;
const STREAM_READY: c_int = 2;
const STREAM_FAILED: c_int = 3;
const STREAM_TERMINATED: c_int = 4;
const STREAM_INTERPOLATE_TIMING: c_int = 0x0002;
const STREAM_AUTO_TIMING_UPDATE: c_int = 0x0008;
const STREAM_DONT_MOVE: c_int = 0x0200;
const OPERATION_RUNNING: c_int = 0;
const SUBSCRIPTION_MASK_SINK: c_int = 0x0001;
const SUBSCRIPTION_MASK_SERVER: c_int = 0x0080;
const EVENT_FACILITY_MASK: c_int = 0x000F;
const EVENT_SINK: c_int = 0x0000;
const EVENT_SERVER: c_int = 0x0007;
const EVENT_TYPE_MASK: c_int = 0x0030;
const EVENT_CHANGE: c_int = 0x0010;

macro_rules! pulse_api {
    ($($name:ident: fn($($arg:ty),*) $(-> $ret:ty)?;)*) => {
        struct Pulse {
            _lib: Library,
            $($name: unsafe extern "C" fn($($arg),*) $(-> $ret)?,)*
        }
        impl Pulse {
            fn load() -> Result<Self, String> {
                // SAFETY: libpulse's initializers have no preconditions; each symbol is read with the
                // signature its header declares.
                unsafe {
                    let lib = Library::new("libpulse.so.0").map_err(|error| error.to_string())?;
                    $(let $name = *lib
                        .get::<unsafe extern "C" fn($($arg),*) $(-> $ret)?>(concat!(stringify!($name), "\0").as_bytes())
                        .map_err(|error| error.to_string())?;)*
                    Ok(Self { _lib: lib, $($name,)* })
                }
            }
        }
    };
}

pulse_api! {
    pa_threaded_mainloop_new: fn() -> Obj;
    pa_threaded_mainloop_start: fn(Obj) -> c_int;
    pa_threaded_mainloop_lock: fn(Obj);
    pa_threaded_mainloop_unlock: fn(Obj);
    pa_threaded_mainloop_get_api: fn(Obj) -> Obj;
    pa_proplist_new: fn() -> Obj;
    pa_proplist_sets: fn(Obj, *const c_char, *const c_char) -> c_int;
    pa_proplist_gets: fn(*const c_void, *const c_char) -> *const c_char;
    pa_proplist_free: fn(Obj);
    pa_context_new_with_proplist: fn(Obj, *const c_char, *const c_void) -> Obj;
    pa_context_connect: fn(Obj, *const c_char, c_int, *const c_void) -> c_int;
    pa_context_get_state: fn(Obj) -> c_int;
    pa_context_disconnect: fn(Obj);
    pa_context_unref: fn(Obj);
    pa_context_get_sink_info_list: fn(Obj, SinkInfoCb, Obj) -> Obj;
    pa_context_get_server_info: fn(Obj, ServerInfoCb, Obj) -> Obj;
    pa_context_set_subscribe_callback: fn(Obj, Option<SubscribeCb>, Obj);
    pa_context_subscribe: fn(Obj, c_int, Option<SuccessCb>, Obj) -> Obj;
    pa_operation_get_state: fn(Obj) -> c_int;
    pa_operation_cancel: fn(Obj);
    pa_operation_unref: fn(Obj);
    pa_stream_new: fn(Obj, *const c_char, *const SampleSpec, *const c_void) -> Obj;
    pa_stream_set_write_callback: fn(Obj, Option<WriteCb>, Obj);
    pa_stream_connect_playback: fn(Obj, *const c_char, *const BufferAttr, c_int, *const c_void, Obj) -> c_int;
    pa_stream_get_state: fn(Obj) -> c_int;
    pa_stream_write: fn(Obj, *const c_void, usize, Option<FreeCb>, i64, c_int) -> c_int;
    pa_stream_get_time: fn(Obj, *mut u64) -> c_int;
    pa_stream_disconnect: fn(Obj) -> c_int;
    pa_stream_unref: fn(Obj);
}

static PULSE: OnceLock<Result<Pulse, String>> = OnceLock::new();

fn pulse() -> Result<&'static Pulse, String> {
    PULSE.get_or_init(Pulse::load).as_ref().map_err(Clone::clone)
}

/// Samples waiting to be written; the first is stream frame `written`.
struct Mix {
    pending: VecDeque<f32>,
    written: u64,
}

static MIX: Mutex<Mix> = Mutex::new(Mix { pending: VecDeque::new(), written: 0 });
/// Set when outputs come or go (or the default changes): a lost output may be back.
static OUTPUTS_CHANGED: AtomicBool = AtomicBool::new(false);
static APP: OnceLock<tauri::AppHandle> = OnceLock::new();

/// Lets output changes reach the settings window as `sound-outputs-changed`.
pub fn init(app: tauri::AppHandle) {
    let _ = APP.set(app);
}

#[derive(serde::Serialize)]
pub struct Output {
    name: String,
    label: String,
}

#[derive(serde::Serialize)]
pub struct Outputs {
    default: String,
    outputs: Vec<Output>,
}

struct Engine {
    pa: &'static Pulse,
    mainloop: Obj,
    context: Obj,
    stream: Obj,
    on: bool,
    /// The sink to play on; empty for the system default (which the stream then follows).
    output: String,
    last_try: Option<Instant>,
}

// SAFETY: the pointers are libpulse objects, only touched with the mainloop lock held (or before the
// mainloop runs); ENGINE's mutex serializes the commands themselves.
unsafe impl Send for Engine {}

static ENGINE: Mutex<Option<Engine>> = Mutex::new(None);

unsafe fn text(pointer: *const c_char) -> String {
    if pointer.is_null() {
        String::new()
    } else {
        CStr::from_ptr(pointer).to_string_lossy().into_owned()
    }
}

unsafe fn property(pa: &Pulse, list: *const c_void, key: &CStr) -> String {
    if list.is_null() {
        String::new()
    } else {
        text((pa.pa_proplist_gets)(list, key.as_ptr()))
    }
}

/// Runs `body` on the engine with the mainloop locked, starting it first if need be.
fn with_engine<T>(start: bool, body: impl FnOnce(&mut Engine) -> Result<T, String>) -> Result<Option<T>, String> {
    let mut guard = ENGINE.lock().map_err(|_| "sound engine poisoned".to_string())?;
    if guard.is_none() {
        if !start {
            return Ok(None);
        }
        *guard = Some(Engine::start()?);
    }
    let engine = guard.as_mut().expect("engine just set");
    // SAFETY: the mainloop lives as long as the process.
    unsafe { (engine.pa.pa_threaded_mainloop_lock)(engine.mainloop) };
    let result = body(engine);
    unsafe { (engine.pa.pa_threaded_mainloop_unlock)(engine.mainloop) };
    result.map(Some)
}

impl Engine {
    fn start() -> Result<Self, String> {
        let pa = pulse()?;
        // SAFETY: plain libpulse calls; the mainloop thread starts with nothing attached yet.
        unsafe {
            let mainloop = (pa.pa_threaded_mainloop_new)();
            if mainloop.is_null() || (pa.pa_threaded_mainloop_start)(mainloop) < 0 {
                return Err("could not start the PulseAudio main loop".into());
            }
            Ok(Self { pa, mainloop, context: null_mut(), stream: null_mut(), on: false, output: String::new(), last_try: None })
        }
    }

    /// Polls `done` with the lock held, letting the main loop run in between, until it holds or `WAIT` passes.
    unsafe fn wait(&self, mut done: impl FnMut() -> bool) -> bool {
        let start = Instant::now();
        loop {
            if done() {
                return true;
            }
            if start.elapsed() > WAIT {
                return false;
            }
            (self.pa.pa_threaded_mainloop_unlock)(self.mainloop);
            std::thread::sleep(Duration::from_millis(2));
            (self.pa.pa_threaded_mainloop_lock)(self.mainloop);
        }
    }

    /// Waits for an operation to finish (its callbacks have run by then), or cancels it.
    unsafe fn finish(&self, operation: Obj) -> bool {
        if operation.is_null() {
            return false;
        }
        let pa = self.pa;
        let done = self.wait(|| (pa.pa_operation_get_state)(operation) != OPERATION_RUNNING);
        if !done {
            (pa.pa_operation_cancel)(operation);
        }
        (pa.pa_operation_unref)(operation);
        done
    }

    unsafe fn connect(&mut self) -> Result<(), String> {
        let pa = self.pa;
        if !self.context.is_null() {
            if (pa.pa_context_get_state)(self.context) == CONTEXT_READY {
                return Ok(());
            }
            // The server went away (a PipeWire restart, say): start over.
            self.close_stream();
            (pa.pa_context_disconnect)(self.context);
            (pa.pa_context_unref)(self.context);
            self.context = null_mut();
        }
        let props = (pa.pa_proplist_new)();
        for (key, value) in [(c"application.name", c"Fliq"), (c"application.id", c"fliq"), (c"application.icon_name", c"fliq")] {
            (pa.pa_proplist_sets)(props, key.as_ptr(), value.as_ptr());
        }
        let api = (pa.pa_threaded_mainloop_get_api)(self.mainloop);
        let context = (pa.pa_context_new_with_proplist)(api, c"Fliq".as_ptr(), props);
        (pa.pa_proplist_free)(props);
        if context.is_null() {
            return Err("could not create a PulseAudio context".into());
        }
        let ready = (pa.pa_context_connect)(context, null(), CONTEXT_NOAUTOSPAWN, null()) >= 0
            && self.wait(|| matches!((pa.pa_context_get_state)(context), CONTEXT_READY | CONTEXT_FAILED | CONTEXT_TERMINATED))
            && (pa.pa_context_get_state)(context) == CONTEXT_READY;
        if !ready {
            (pa.pa_context_disconnect)(context);
            (pa.pa_context_unref)(context);
            return Err("no PulseAudio server".into());
        }
        (pa.pa_context_set_subscribe_callback)(context, Some(on_event), null_mut());
        let subscribing = (pa.pa_context_subscribe)(context, SUBSCRIPTION_MASK_SINK | SUBSCRIPTION_MASK_SERVER, None, null_mut());
        if !subscribing.is_null() {
            (pa.pa_operation_unref)(subscribing);
        }
        self.context = context;
        Ok(())
    }

    unsafe fn stream_ready(&self) -> bool {
        !self.stream.is_null() && (self.pa.pa_stream_get_state)(self.stream) == STREAM_READY
    }

    unsafe fn close_stream(&mut self) {
        if self.stream.is_null() {
            return;
        }
        let pa = self.pa;
        (pa.pa_stream_set_write_callback)(self.stream, None, null_mut());
        (pa.pa_stream_disconnect)(self.stream);
        (pa.pa_stream_unref)(self.stream);
        self.stream = null_mut();
    }

    /// Opens the stream on the chosen output. A named output that is missing is not an error: the stream
    /// opens once it appears. Named outputs never move elsewhere; the default one follows the default.
    unsafe fn open_stream(&mut self) {
        self.close_stream();
        self.last_try = Some(Instant::now());
        OUTPUTS_CHANGED.store(false, Ordering::SeqCst);
        let pa = self.pa;
        let spec = SampleSpec { format: SAMPLE_FLOAT32LE, rate: RATE, channels: CHANNELS as u8 };
        let stream = (pa.pa_stream_new)(self.context, c"Flip sound".as_ptr(), &spec, null());
        if stream.is_null() {
            return;
        }
        if let Ok(mut mix) = MIX.lock() {
            mix.pending.clear();
            mix.written = 0;
        }
        let bytes = |ms: u32| RATE / 1000 * ms * FRAME_BYTES as u32;
        let attr = BufferAttr { maxlength: u32::MAX, tlength: bytes(AHEAD_MS), prebuf: u32::MAX, minreq: bytes(REQUEST_MS), fragsize: u32::MAX };
        let device = CString::new(self.output.as_str()).ok().filter(|name| !name.as_bytes().is_empty());
        let mut flags = STREAM_INTERPOLATE_TIMING | STREAM_AUTO_TIMING_UPDATE;
        if device.is_some() {
            flags |= STREAM_DONT_MOVE;
        }
        (pa.pa_stream_set_write_callback)(stream, Some(on_write), null_mut());
        let device_ptr = device.as_ref().map_or(null(), |name| name.as_ptr());
        let started = (pa.pa_stream_connect_playback)(stream, device_ptr, &attr, flags, null(), null_mut()) >= 0
            && self.wait(|| matches!((pa.pa_stream_get_state)(stream), STREAM_READY | STREAM_FAILED | STREAM_TERMINATED));
        if started && (pa.pa_stream_get_state)(stream) == STREAM_READY {
            self.stream = stream;
        } else {
            (pa.pa_stream_set_write_callback)(stream, None, null_mut());
            (pa.pa_stream_disconnect)(stream);
            (pa.pa_stream_unref)(stream);
        }
    }

    /// Mixes `samples` (mono) in so they are heard `at` seconds from now.
    unsafe fn schedule(&self, samples: &[f32], at: f64) {
        let mut usec = 0u64;
        let heard = ((self.pa.pa_stream_get_time)(self.stream, &mut usec) == 0).then(|| usec * RATE as u64 / 1_000_000);
        let Ok(mut mix) = MIX.lock() else { return };
        let now = heard.unwrap_or(mix.written);
        let target = now + (at.clamp(0.0, 3.0) * RATE as f64) as u64;
        let offset = target.saturating_sub(mix.written) as usize;
        let end = offset + samples.len();
        if mix.pending.len() < end {
            mix.pending.resize(end, 0.0);
        }
        for (index, sample) in samples.iter().enumerate() {
            mix.pending[offset + index] += sample;
        }
    }
}

/// The server wants `bytes` more: the next pending samples, silence past them.
unsafe extern "C" fn on_write(stream: Obj, bytes: usize, _: Obj) {
    let Some(Ok(pa)) = PULSE.get() else { return };
    let frames = bytes / FRAME_BYTES;
    if frames == 0 {
        return;
    }
    let mut buffer = Vec::with_capacity(frames * CHANNELS);
    if let Ok(mut mix) = MIX.lock() {
        for _ in 0..frames {
            let sample = mix.pending.pop_front().unwrap_or(0.0).clamp(-1.0, 1.0);
            buffer.extend_from_slice(&[sample; CHANNELS]);
        }
        mix.written += frames as u64;
    } else {
        buffer.resize(frames * CHANNELS, 0.0);
    }
    // libpulse copies the data (no free callback), so the buffer may go when this returns.
    (pa.pa_stream_write)(stream, buffer.as_ptr().cast(), frames * FRAME_BYTES, None, 0, 0);
}

unsafe extern "C" fn on_event(_: Obj, event: c_int, _: u32, _: Obj) {
    let facility = event & EVENT_FACILITY_MASK;
    let sink_came_or_went = facility == EVENT_SINK && event & EVENT_TYPE_MASK != EVENT_CHANGE;
    if sink_came_or_went || facility == EVENT_SERVER {
        OUTPUTS_CHANGED.store(true, Ordering::SeqCst);
        if let Some(app) = APP.get() {
            let _ = app.emit("sound-outputs-changed", ());
        }
    }
}

unsafe extern "C" fn on_sink(_: Obj, info: *const SinkInfo, end: c_int, list: Obj) {
    let Some(Ok(pa)) = PULSE.get() else { return };
    if end != 0 || info.is_null() {
        return;
    }
    let info = &*info;
    let description = text(info.description);
    // A monitor's speakers (HDMI or DisplayPort): PipeWire names the node after the display's EDID, e.g.
    // "AORUS FV43U" where the description says "GA102 High Definition Audio Controller Digital Stereo".
    // Anything else goes by its description.
    let nick = property(pa, info.proplist, c"node.nick");
    let hdmi = property(pa, info.proplist, c"device.profile.name").starts_with("hdmi");
    let label = if hdmi && !nick.is_empty() { nick } else { description };
    (*(list as *mut Vec<Output>)).push(Output { name: text(info.name), label });
}

unsafe extern "C" fn on_server(_: Obj, info: *const ServerInfo, default: Obj) {
    if !info.is_null() {
        *(default as *mut String) = text((*info).default_sink_name);
    }
}

/// The outputs there are now, and which one is the system default.
pub fn outputs() -> Result<Outputs, String> {
    with_engine(true, |engine| unsafe {
        engine.connect()?;
        let pa = engine.pa;
        let mut outputs: Vec<Output> = Vec::new();
        let listing = (pa.pa_context_get_sink_info_list)(engine.context, on_sink, (&mut outputs as *mut Vec<Output>).cast());
        if !engine.finish(listing) {
            return Err("the output list did not arrive".into());
        }
        let mut default = String::new();
        let asking = (pa.pa_context_get_server_info)(engine.context, on_server, (&mut default as *mut String).cast());
        engine.finish(asking);
        Ok(Outputs { default, outputs })
    })
    .map(|outputs| outputs.expect("engine started"))
}

/// Sound on or off, and the output to use ("" for the system default). Opens the stream ahead of the
/// first sound so nothing has to wake up for it; off closes it. Fails only where libpulse is missing.
pub fn use_output(on: bool, output: String) -> Result<(), String> {
    with_engine(on, |engine| unsafe {
        if !on {
            engine.close_stream();
            engine.on = false;
            return Ok(());
        }
        if !engine.on || engine.output != output || !engine.stream_ready() {
            engine.on = true;
            engine.output = output;
            // No server right now is not an error either: the next sound looks again.
            if engine.connect().is_ok() {
                engine.open_stream();
            }
        }
        Ok(())
    })
    .map(|_| ())
}

/// Plays mono samples at `RATE`, `at` seconds from now. Without its output (gone, or sound off) the sound
/// is dropped: it never goes anywhere else.
pub fn play(samples: Vec<f32>, at: f64) -> Result<(), String> {
    with_engine(false, |engine| unsafe {
        if !engine.on {
            return Ok(());
        }
        if !engine.stream_ready() {
            let due = engine.last_try.map_or(true, |time| time.elapsed() > RETRY);
            if (OUTPUTS_CHANGED.load(Ordering::SeqCst) || due) && engine.connect().is_ok() {
                engine.open_stream();
            }
            if !engine.stream_ready() {
                return Ok(());
            }
        }
        engine.schedule(&samples, at);
        Ok(())
    })
    .map(|_| ())
}

#[cfg(test)]
mod tests {
    // Reads real sinks through the struct layouts above; skipped without a sound server.
    #[test]
    fn lists_outputs_with_names_and_labels() {
        let Ok(found) = super::outputs() else { return };
        for output in &found.outputs {
            println!("{} => {}", output.name, output.label);
            assert!(!output.name.is_empty() && !output.label.is_empty());
        }
        assert!(found.outputs.is_empty() || found.outputs.iter().any(|output| output.name == found.default));
    }
}
