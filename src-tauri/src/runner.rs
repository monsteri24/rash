use std::{
    io::Read,
    path::Path,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

const LIMIT: usize = 96 * 1024;
#[derive(Debug)]
pub struct RunResult {
    pub stdout: String,
    pub stderr: String,
    pub code: Option<i32>,
    pub timed_out: bool,
    pub truncated: bool,
}
fn collect(mut stream: impl Read + Send + 'static) -> mpsc::Receiver<(String, bool)> {
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let mut bytes = Vec::new();
        let mut buf = [0u8; 8192];
        let mut truncated = false;
        loop {
            match stream.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let keep = n.min(LIMIT.saturating_sub(bytes.len()));
                    bytes.extend_from_slice(&buf[..keep]);
                    truncated |= keep < n;
                }
                Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(_) => {
                    truncated = true;
                    break;
                }
            }
        }
        let _ = tx.send((String::from_utf8_lossy(&bytes).into_owned(), truncated));
    });
    rx
}
fn execute(mut cmd: Command, root: &Path, timeout: Duration) -> Result<RunResult, String> {
    cmd.current_dir(root)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let out = collect(child.stdout.take().ok_or("Missing stdout")?);
    let err = collect(child.stderr.take().ok_or("Missing stderr")?);
    let start = Instant::now();
    let mut timed_out = false;
    let code = loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            break status.code();
        }
        if start.elapsed() >= timeout {
            timed_out = true;
            #[cfg(unix)]
            {
                extern "C" {
                    fn kill(pid: i32, sig: i32) -> i32;
                }
                // The child leads its own group and has not been reaped yet.
                unsafe {
                    kill(-(child.id() as i32), 9);
                }
            }
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                if let Some(root) = std::env::var_os("SystemRoot") {
                    let _ = Command::new(Path::new(&root).join("System32/taskkill.exe"))
                        .args(["/PID", &child.id().to_string(), "/T", "/F"])
                        .creation_flags(0x08000000)
                        .output();
                }
            }
            let _ = child.kill();
            break child.wait().ok().and_then(|s| s.code());
        }
        thread::sleep(Duration::from_millis(25));
    };
    let (stdout, a) = out
        .recv_timeout(Duration::from_secs(1))
        .unwrap_or_else(|_| ("[stdout still open]".into(), true));
    let (stderr, b) = err
        .recv_timeout(Duration::from_secs(1))
        .unwrap_or_else(|_| ("[stderr still open]".into(), true));
    Ok(RunResult {
        stdout,
        stderr,
        code,
        timed_out,
        truncated: a || b,
    })
}
pub fn shell(root: &Path, command: &str) -> Result<RunResult, String> {
    if command.trim().is_empty() || command.len() > 8192 || command.contains('\0') {
        return Err("Invalid command".into());
    }
    #[cfg(windows)]
    let mut cmd = {
        let mut c = Command::new("cmd.exe");
        c.args(["/d", "/s", "/c", command]);
        c
    };
    #[cfg(not(windows))]
    let mut cmd = {
        let mut c = Command::new("/bin/sh");
        c.args(["-c", command]);
        c
    };
    cmd.env("GIT_TERMINAL_PROMPT", "0");
    execute(cmd, root, Duration::from_secs(30))
}
pub fn git(root: &Path, view: &str) -> Result<RunResult, String> {
    let args: &[&str] = match view {
        "status" => &["status", "--short", "--branch"],
        "diff" => &["diff", "--no-ext-diff", "--no-textconv", "HEAD", "--"],
        "log" => &["log", "-8", "--oneline", "--no-decorate"],
        _ => return Err("Unsupported Git view".into()),
    };
    let mut cmd = Command::new("git");
    cmd.env("GIT_TERMINAL_PROMPT", "0")
        .args(["--no-pager", "-c", "core.fsmonitor=false"])
        .args(args);
    execute(cmd, root, Duration::from_secs(15))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_empty() {
        assert!(shell(Path::new("."), " ").is_err());
    }
    #[test]
    fn rejects_invalid_git_view() {
        assert!(git(Path::new("."), "push").is_err());
    }
    #[test]
    fn command_output() {
        let result = shell(Path::new("."), "echo Rash").unwrap();
        assert_eq!(result.code, Some(0));
        assert_eq!(result.stdout.trim(), "Rash");
        assert!(!result.timed_out);
    }
    #[test]
    fn stdout_and_stderr() {
        let result = shell(Path::new("."), "echo first && echo second >&2").unwrap();
        assert!(result.stdout.contains("first"));
        assert!(result.stderr.contains("second"));
    }
    #[cfg(unix)]
    #[test]
    fn descendant_timeout() {
        let mut c = Command::new("/bin/sh");
        c.args(["-c", "sleep 4 & wait"]);
        let r = execute(c, Path::new("."), Duration::from_millis(100)).unwrap();
        assert!(r.timed_out && !r.truncated);
    }
    #[test]
    fn timeout() {
        #[cfg(not(windows))]
        {
            let mut c = Command::new("/bin/sleep");
            c.arg("2");
            let r = execute(c, Path::new("."), Duration::from_millis(60)).unwrap();
            assert!(r.timed_out);
        }
    }
}

pub fn run_file(path:&Path)->Result<RunResult,String>{
    if !path.symlink_metadata().map_err(|e|e.to_string())?.is_file(){return Err("Expected a regular file".into())}
    let root=path.parent().ok_or("Missing directory")?;
    let ext=path.extension().and_then(|v|v.to_str()).unwrap_or("");
    let timeout=Duration::from_secs(30);
    let temp=tempfile::tempdir().map_err(|e|e.to_string())?;
    let exe=temp.path().join(if cfg!(windows){"program.exe"}else{"program"});
    let mut cmd=match ext {
        "py"|"js"|"mjs"=>{
            let mut c=Command::new(if ext!="py"{"node"}else if cfg!(windows){"python"}else{"python3"});
            c.arg(path);c
        },
        "c"|"cpp"|"rs"=>{
            let mut c=Command::new(match ext{"rs"=>"rustc","c"=>"gcc",_=>"g++"});
            c.arg(path).arg("-o").arg(&exe);
            let result=execute(c,root,timeout)?;
            if result.code!=Some(0)||result.timed_out{return Ok(result)}
            Command::new(exe)
        },
        _=>return Err("Unsupported file extension".into())
    };
    cmd.env("RASH_RUN","1");
    execute(cmd,root,timeout)
}
