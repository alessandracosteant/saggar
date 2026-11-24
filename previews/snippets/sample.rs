use std::collections::HashMap;

/// A color in OKLCH.
#[derive(Debug, Clone, Copy)]
pub struct Oklch { pub l: f64, pub c: f64, pub h: f64 }

pub fn bisect<F: Fn(f64) -> bool>(mut lo: f64, mut hi: f64, pass: F) -> f64 {
    for _ in 0..60 {
        let mid = (lo + hi) / 2.0;
        if pass(mid) { lo = mid } else { hi = mid }
    }
    lo
}

fn main() {
    let mut cache: HashMap<&str, Oklch> = HashMap::new();
    cache.insert("clay", Oklch { l: 0.672, c: 0.131, h: 38.8 });
    println!("{:?} {}", cache.get("clay"), bisect(0.0, 1.0, |x| x < 0.5));
}
