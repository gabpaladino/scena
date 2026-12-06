use serde_json::Value;
use std::{
    fs,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
    process::{Child, Command, Output, Stdio},
    thread,
    time::Duration,
};
use tempfile::TempDir;

struct Profile {
    dir: TempDir,
    binary: PathBuf,
}
impl Profile {
    fn new() -> Self {
        let dir = TempDir::new().unwrap();
        let binary = dir.path().join("scena");
        // Keep the writable executable descriptor out of concurrent test forks.
        let copied = Command::new("cp")
            .arg(env!("CARGO_BIN_EXE_scena"))
            .arg(&binary)
            .status()
            .unwrap();
        assert!(copied.success(), "failed to copy the test executable");
        Self { dir, binary }
    }
    fn cmd(&self) -> Command {
        let mut cmd = Command::new(&self.binary);
        cmd.current_dir(self.dir.path())
            .env("SCENA_PROFILE", self.dir.path().join("private"))
            .env("SCENA_NO_BROWSER", "1");
        cmd
    }
    fn record(&self) -> PathBuf {
        self.dir.path().join("private/owner.json")
    }
    fn open(&self, path: &Path) -> Output {
        self.cmd().arg("open").arg(path).output().unwrap()
    }
    fn fixture(&self) -> PathBuf {
        let path = self.dir.path().join("index.html");
        fs::write(&path, include_str!("../poc/proposal.html")).unwrap();
        path
    }
}
impl Drop for Profile {
    fn drop(&mut self) {
        let _ = self.cmd().arg("stop").output();
    }
}
struct Foreground(Child);
impl Drop for Foreground {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}
fn url(out: Output) -> (String, String) {
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    let text = String::from_utf8(out.stdout).unwrap();
    let mut lines = text.lines();
    let review = lines.next().unwrap().strip_prefix("Review ").unwrap();
    let (host, path) = lines
        .next()
        .unwrap()
        .strip_prefix("http://")
        .unwrap()
        .split_once('/')
        .unwrap();
    assert_eq!(path, format!("reviews/{review}"));
    (host.to_string(), format!("/{path}"))
}
fn request(
    host: &str,
    method: &str,
    path: &str,
    authority: &str,
    headers: &str,
) -> (String, String) {
    let mut socket = TcpStream::connect(host).unwrap();
    socket
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    write!(socket,"{method} {path} HTTP/1.1\r\nHost: {authority}\r\n{headers}Content-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
    let mut response = String::new();
    socket.read_to_string(&mut response).unwrap();
    let (head, body) = response.split_once("\r\n\r\n").unwrap();
    (head.to_string(), body.to_string())
}
fn get(host: &str, path: &str) -> (String, String) {
    let res = request(host, "GET", path, host, "");
    assert!(res.0.starts_with("HTTP/1.1 200"), "{}", res.0);
    res
}
#[test]
fn detached_handoff_and_delivery() {
    let p = Profile::new();
    let source = p.fixture();
    let spawn = || {
        p.cmd()
            .arg("open")
            .arg(&source)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap()
    };
    let first = spawn();
    let second = spawn();
    let (host, path) = url(first.wait_with_output().unwrap());
    assert_eq!(
        url(second.wait_with_output().unwrap()),
        (host.clone(), path.clone())
    );
    let folder = p.open(p.dir.path());
    assert!(
        String::from_utf8_lossy(&folder.stdout)
            .lines()
            .any(|line| line == format!("Source {}", source.canonicalize().unwrap().display()))
    );
    assert_eq!(url(folder), (host.clone(), path.clone()));
    let failed_launch = p
        .cmd()
        .env_remove("SCENA_NO_BROWSER")
        .env("PATH", "")
        .arg("open")
        .arg(&source)
        .output()
        .unwrap();
    assert!(String::from_utf8_lossy(&failed_launch.stderr).contains("Browser launch failed"));
    assert_eq!(url(failed_launch), (host.clone(), path.clone()));
    let copy = p.dir.path().join("copy.html");
    fs::copy(&source, &copy).unwrap();
    assert_ne!(url(p.open(&copy)).1, path);
    let (_, shell) = get(&host, &path);
    let mut count = 0;
    for asset in shell
        .split('"')
        .filter(|value| value.starts_with("/assets/"))
    {
        let (head, body) = get(&host, asset);
        assert!(head.contains(if asset.ends_with(".js") {
            "text/javascript"
        } else {
            "text/css"
        }));
        assert!(!body.is_empty());
        count += 1;
    }
    assert!(count >= 2);
    let review: Value = serde_json::from_str(&get(&host, &format!("/api{path}")).1).unwrap();
    let preview = review["preview"].as_str().unwrap();
    let direct = request(&host, "GET", preview, &host, "Sec-Fetch-Dest: document\r\n");
    assert!(direct.0.starts_with("HTTP/1.1 403"));
    assert!(!direct.1.contains("<script"));
    let (headers, html) = request(
        &host,
        "GET",
        preview,
        &host,
        "Sec-Fetch-Dest: iframe\r\nSec-Fetch-Site: same-origin\r\n",
    );
    assert!(headers.starts_with("HTTP/1.1 200"));
    for policy in [
        "sandbox allow-scripts;",
        "default-src 'none'",
        "form-action 'none'",
        "frame-ancestors 'self'",
    ] {
        assert!(headers.contains(policy));
    }
    assert_eq!(
        html.replace(include_str!("../src/preview-bridge.html"), ""),
        include_str!("../poc/proposal.html")
    );
    assert_eq!(
        fs::read_to_string(source).unwrap(),
        include_str!("../poc/proposal.html")
    );
    assert_eq!(
        fs::metadata(p.record()).unwrap().permissions().mode() & 0o077,
        0
    );
    let record: Value = serde_json::from_slice(&fs::read(p.record()).unwrap()).unwrap();
    let auth = format!(
        "Authorization: Bearer {}\r\n",
        record["token"].as_str().unwrap()
    );
    for route in ["/owner/register", "/owner/stop"] {
        for (authority, headers, status) in [
            (host.as_str(), String::new(), 401),
            ("untrusted.invalid", auth.clone(), 403),
            (host.as_str(), format!("{auth}Origin: null\r\n"), 403),
        ] {
            assert!(
                request(&host, "POST", route, authority, &headers)
                    .0
                    .starts_with(&format!("HTTP/1.1 {status}"))
            );
        }
    }
    get(&host, &path);
    assert!(p.cmd().arg("stop").status().unwrap().success());
    assert!(!p.record().exists());
    assert!(TcpStream::connect(host).is_err());
}
#[test]
fn foreground_and_stale_record() {
    let p = Profile::new();
    let source = p.fixture();
    let mut fg = Foreground(p.cmd().arg("serve").spawn().unwrap());
    for _ in 0..200 {
        if p.record().exists() {
            break;
        }
        thread::sleep(Duration::from_millis(25));
    }
    let (host, path) = url(p.open(&source));
    get(&host, &path);
    fg.0.kill().unwrap();
    fg.0.wait().unwrap();
    assert!(p.record().exists());
    let (host, path) = url(p.open(&source));
    get(&host, &path);
}
#[test]
fn stop_verifies_identity_before_sending_credentials() {
    let profile = Profile::new();
    let source = profile.fixture();
    url(profile.open(&source));
    let mut stale: Value = serde_json::from_slice(&fs::read(profile.record()).unwrap()).unwrap();
    assert!(profile.cmd().arg("stop").status().unwrap().success());

    let other = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    stale["port"] = other.local_addr().unwrap().port().into();
    fs::write(profile.record(), serde_json::to_vec(&stale).unwrap()).unwrap();
    let responder = thread::spawn(move || {
        let (mut client, _) = other.accept().unwrap();
        let mut request = [0; 2048];
        let count = client.read(&mut request).unwrap();
        let head = std::str::from_utf8(&request[..count]).unwrap();
        assert!(head.starts_with("GET /owner/identity/"));
        assert!(!head.to_ascii_lowercase().contains("authorization:"));
        client
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nother")
            .unwrap();
        client
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        assert_eq!(client.read(&mut request).unwrap(), 0);
    });
    assert!(!profile.cmd().arg("stop").output().unwrap().status.success());
    responder.join().unwrap();
    url(profile.open(&source));
}
#[test]
fn portable_boundaries() {
    let p = Profile::new();
    assert!(String::from_utf8_lossy(&p.open(p.dir.path()).stderr).contains("index.html"));
    let file = p.dir.path().join("index.html");
    let mut html =
        b"<style>p{color:red}</style><svg><circle r='1'/></svg><p>ok</p><script>void 0</script>"
            .to_vec();
    html.resize(5 * 1024 * 1024, b' ');
    fs::write(&file, &html).unwrap();
    url(p.open(&file));
    assert_eq!(fs::read(&file).unwrap(), html);
    html.push(b' ');
    fs::write(&file, &html).unwrap();
    assert!(String::from_utf8_lossy(&p.open(&file).stderr).contains("5 MiB"));
    let local = r##"<svg><defs><linearGradient id="local"/></defs><rect fill="url(#local)"/></svg>
        <picture><source srcset="data:image/png;base64,AA== 1x, data:image/png;base64,AQ== 2x"><img srcset="data:image/png;base64,AA==, data:image/png;base64,AQ== 2x"></picture>
        <a href="&#35;local">Local</a><a href="&num;local">Local</a>
        <script type="application/json">{"sample":"import('./sample.js')"}</script>
        <script type="module">export const example = "import './sample.js'";</script>"##;
    fs::write(&file, local).unwrap();
    url(p.open(&file));
    assert_eq!(fs::read_to_string(&file).unwrap(), local);
    for (input, dependency) in [
        ("<img src='photo.png'>", "photo.png"),
        (
            "<img srcset='data:image/png;base64,AA== 1x, missing.png 2x'>",
            "missing.png",
        ),
        ("<img src='photo&#46;png'>", "photo.png"),
        ("<script>import('./controls.js')</script>", "./controls.js"),
        (
            "<script type='mod&#117;le'>import './controls.js'</script>",
            "./controls.js",
        ),
        (
            "<style>p{background:image-set('photo.png' 1x)}</style>",
            "photo.png",
        ),
        (
            "<script src='data:text/javascript,/*photo.png*/'></script>",
            "photo.png",
        ),
        ("<style>div{background:url(photo.png)}</style>", "photo.png"),
        (
            "<svg><g filter='url(filters.svg#shadow)'/></svg>",
            "filters.svg#shadow",
        ),
        (
            r#"<svg><path fill="url('paint.svg#ink')"/></svg>"#,
            "paint.svg#ink",
        ),
        (
            "<script type='MODULE'>import { init } from './controls.js'; init()</script>",
            "./controls.js",
        ),
        (
            "<script type='module'>export * from './actions.js';</script>",
            "./actions.js",
        ),
        (
            "<script type='module'>await import('./panel.js')</script>",
            "./panel.js",
        ),
    ] {
        fs::write(&file, input).unwrap();
        let out = p.open(&file);
        assert!(!out.status.success());
        assert!(String::from_utf8_lossy(&out.stderr).contains(dependency));
        assert_eq!(fs::read_to_string(&file).unwrap(), input);
    }
}
#[test]
fn bridge_admission() {
    assert!(
        Command::new("node")
            .arg("tests/bridge.mjs")
            .status()
            .unwrap()
            .success()
    );
}
