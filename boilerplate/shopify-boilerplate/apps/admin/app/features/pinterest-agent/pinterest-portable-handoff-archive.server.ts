/** Build a dependency-free ZIP of reviewed cached deliverables, without an agent connection. */
export class PinterestPortableHandoffArchive {
  createArchive(files: Record<string, string>): Buffer {
    const names = Object.keys(files);
    if (!names.length || names.length > 100)
      throw Error("No bounded saved handoff is available");
    const local: Buffer[] = [];
    const central: Buffer[] = [];
    let offset = 0,
      total = 0;
    for (const name of names) {
      if (
        !/^[A-Za-z0-9_.\/-]{1,150}$/.test(name) ||
        name.startsWith("/") ||
        name.split("/").some((part) => ["..", "."].includes(part)) ||
        !/\.(json|md|csv|svg)$/i.test(name) ||
        typeof files[name] !== "string"
      )
        throw Error("Unsafe handoff filename");
      const filename = Buffer.from(name, "utf8"),
        content = Buffer.from(files[name], "utf8");
      total += content.length;
      if (total > 5000000) throw Error("Handoff size exceeds export limit");
      let crc = 0xffffffff;
      for (const byte of content) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++)
          crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      crc = (crc ^ 0xffffffff) >>> 0;
      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0);
      header.writeUInt16LE(20, 4);
      header.writeUInt16LE(0x800, 6);
      header.writeUInt16LE(33, 12);
      header.writeUInt32LE(crc, 14);
      header.writeUInt32LE(content.length, 18);
      header.writeUInt32LE(content.length, 22);
      header.writeUInt16LE(filename.length, 26);
      local.push(header, filename, content);
      const entry = Buffer.alloc(46);
      entry.writeUInt32LE(0x02014b50, 0);
      entry.writeUInt16LE(20, 4);
      entry.writeUInt16LE(20, 6);
      entry.writeUInt16LE(0x800, 8);
      entry.writeUInt16LE(33, 14);
      entry.writeUInt32LE(crc, 16);
      entry.writeUInt32LE(content.length, 20);
      entry.writeUInt32LE(content.length, 24);
      entry.writeUInt16LE(filename.length, 28);
      entry.writeUInt32LE(offset, 42);
      central.push(entry, filename);
      offset += header.length + filename.length + content.length;
    }
    const directory = Buffer.concat(central),
      end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(names.length, 8);
    end.writeUInt16LE(names.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...local, directory, end]);
  }
}
