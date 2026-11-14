// Tiny mDNS browser for Hue bridges (_hue._tcp.local) — zero dependencies.
//
// We send a one-shot PTR query from a random (non-5353) UDP port. Per RFC 6762
// §6.7 that is a "legacy unicast" query, so responders answer straight back to
// our socket — no need to bind 5353 (which Windows' own mDNS service holds).
// The query goes out on every IPv4 interface so multi-NIC PCs (VPN, Hyper-V,
// Wi-Fi + Ethernet) still reach the LAN the bridge lives on.
const dgram = require('dgram');
const os = require('os');

const MDNS_ADDR = '224.0.0.251';
const MDNS_PORT = 5353;
const SERVICE = '_hue._tcp.local';

function buildQuery(name) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  const labels = name.split('.').map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)]));
  const tail = Buffer.alloc(5);
  tail.writeUInt16BE(12, 1); // QTYPE  = PTR
  tail.writeUInt16BE(1, 3);  // QCLASS = IN
  return Buffer.concat([header, ...labels, tail]);
}

function ipv4Interfaces() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

/**
 * Resolves to the unique IPv4 addresses that answered for _hue._tcp.
 * Never rejects — no network / blocked multicast just yields [].
 */
function browseHue({ timeoutMs = 2500 } = {}) {
  return new Promise((resolve) => {
    const found = new Set();
    const sockets = [];
    const marker = Buffer.from('_hue');
    const query = buildQuery(SERVICE);

    const finish = () => {
      for (const s of sockets) { try { s.close(); } catch { /* already closed */ } }
      resolve([...found]);
    };

    const ifaces = ipv4Interfaces();
    for (const addr of ifaces.length ? ifaces : [undefined]) {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(sock);
      sock.on('error', () => { /* e.g. interface went away — ignore */ });
      sock.on('message', (msg, rinfo) => {
        // Any DNS response mentioning _hue came from a bridge; the sender
        // address is the bridge itself. It is verified via /api/config later.
        if (msg.length > 12 && (msg[2] & 0x80) && msg.includes(marker)) found.add(rinfo.address);
      });
      sock.bind(0, addr, () => {
        try {
          if (addr) sock.setMulticastInterface(addr);
          sock.send(query, MDNS_PORT, MDNS_ADDR);
          // A second shot a bit later — UDP multicast loves to drop the first.
          setTimeout(() => { try { sock.send(query, MDNS_PORT, MDNS_ADDR); } catch { /* closed */ } }, 600);
        } catch { /* no multicast route on this interface */ }
      });
    }
    setTimeout(finish, timeoutMs);
  });
}

module.exports = { browseHue, buildQuery };
