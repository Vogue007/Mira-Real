// Ground calibration in metres for the test Luna model (lunar.glb SHA-256
// a92da0f002b6e2648f0f8088febc0dccfd758f42b14186e490f7fd7b98c3a164).
// Samples are lowest skinned vertices after the game's normalization.
const IDLE = [-.126,-.123,-.122,-.122,-.122,-.121,-.120,-.120,-.119,-.119,-.119,-.119,-.119,-.118,-.118,-.117,-.117,-.117,-.115,-.114,-.113,-.112,-.112,-.112,-.111,-.111,-.111,-.110,-.111,-.112,-.113,-.113,-.112,-.112,-.112,-.112,-.112,-.111,-.110,-.109,-.108,-.108,-.109,-.109,-.108,-.108,-.107,-.107];
const CRAWL = [-.011,.014,.042,.055,.052,.035,.013,-.017,-.047,-.063,-.065,-.054,-.033,-.009,.014,.033,.050,.059,.059,.043,.015,-.012,-.030,-.040,-.042,-.038,-.026,-.004,.022,.047,.065,.073,.062,.049,.034,-.011,-.040,-.038,-.020,-.001,.014,.023,.023,.018,.009,.001,0,-.010];

function sample(table, action) {
  const duration = action.getClip().duration;
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const phase = ((action.time / duration) % 1 + 1) % 1 * table.length;
  const index = Math.floor(phase), fraction = phase - index;
  return table[index] + (table[(index + 1) % table.length] - table[index]) * fraction;
}

export function proneGroundOffset(idle, crawl) {
  if (!idle || !crawl) return 0;
  return -(sample(IDLE, idle) * idle.getEffectiveWeight() + sample(CRAWL, crawl) * crawl.getEffectiveWeight());
}
