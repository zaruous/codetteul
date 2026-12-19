//! 민감 정보 검사. 웹의 web/src/lib/sensitive.ts 와 같은 규칙을 쓴다.
//! 찾은 값은 그대로 돌려주지 않고 앞부분만 남겨 가린다.
use regex::Regex;
use std::sync::LazyLock;

static RULES: LazyLock<Vec<(&'static str, Regex)>> = LazyLock::new(|| {
    [
        ("개인 키", r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
        ("GitLab 토큰", r"\bglpat-[A-Za-z0-9_-]{20,}"),
        ("GitHub 토큰", r"\bgh[pousr]_[A-Za-z0-9]{30,}"),
        ("AWS 액세스 키", r"\bAKIA[0-9A-Z]{16}\b"),
        ("API 키", r"\bsk-[A-Za-z0-9_-]{20,}"),
        ("Slack 토큰", r"\bxox[abprs]-[A-Za-z0-9-]{10,}"),
        ("JWT", r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"),
        ("주소에 들어간 계정·비밀번호", r"(?i)\b[a-z][a-z0-9+.-]*://[^\s:@/]+:[^\s@/]+@"),
        (
            "비밀번호·키 값",
            r#"(?i)\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|private[_-]?token)\s*[:=]\s*["']?[^\s"'<>]{4,}"#,
        ),
        (
            "IP 주소",
            r"\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b",
        ),
    ]
    .into_iter()
    .map(|(kind, re)| (kind, Regex::new(re).expect("민감 정보 규칙")))
    .collect()
});

const IGNORED_IPS: [&str; 2] = ["127.0.0.1", "0.0.0.0"];

fn mask(s: &str) -> String {
    let n = s.chars().count();
    let keep = 6.min(n.div_ceil(3));
    let head: String = s.chars().take(keep).collect();
    head + &"•".repeat((n - keep).clamp(4, 10))
}

/// 1.2.3.4 앞뒤로 숫자나 점이 이어지면(SVG 경로 `.59.3.45.32.34`, 버전 1.2.3.4.5) IP 로 보지 않는다.
fn in_number_run(line: &str, start: usize, end: usize) -> bool {
    let b = line.as_bytes();
    let before = start > 0 && (b[start - 1] == b'.' || b[start - 1].is_ascii_digit());
    let after = b.get(end) == Some(&b'.') && b.get(end + 1).is_some_and(u8::is_ascii_digit);
    before || after
}

/// (줄 번호, 종류, 가린 값). 같은 종류·값은 한 번만.
pub fn scan(text: &str) -> Vec<(usize, &'static str, String)> {
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for (i, line) in text.lines().enumerate() {
        for (kind, re) in RULES.iter() {
            for m in re.find_iter(line) {
                let v = m.as_str();
                if *kind == "IP 주소" && (IGNORED_IPS.contains(&v) || in_number_run(line, m.start(), m.end())) {
                    continue;
                }
                if seen.insert((*kind, v.to_owned())) {
                    out.push((i + 1, *kind, mask(v)));
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn finds_and_masks() {
        let found = super::scan(
            "ok\npassword = hunter2hunter2\nhost 127.0.0.1 10.1.2.3\n<path d=\"M14.25.18l.9.2.73.26.59.3.45.32\"/> v1.2.3.4.5",
        );
        let kinds: Vec<_> = found.iter().map(|f| f.1).collect();
        assert_eq!(kinds, ["비밀번호·키 값", "IP 주소"]);
        assert_eq!(found[0].0, 2);
        assert!(!found[0].2.contains("hunter2hunter2"));
    }
}
