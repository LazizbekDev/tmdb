import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import mongoose from "mongoose";

const START_TIMEOUT_MS = 20 * 1000;

function findMongod() {
  const inPath = (process.env.PATH || "")
    .split(delimiter)
    .map((dir) => join(dir, "mongod"))
    .find((file) => existsSync(file));
  if (inPath) {
    return inPath;
  }
  // mongodb-memory-server boshqa loyihalarda yuklab qo'ygan nusxa
  const cache = join(homedir(), ".cache", "mongodb-binaries");
  const name = existsSync(cache) && readdirSync(cache).find((file) => /^mongod-[^/]*\d$/.test(file));
  return name ? join(cache, name) : null;
}

const mongod = findMongod();

// describe() uchun: mongod bo'lmasa testlar yiqilmaydi, sababi bilan o'tkazib yuboriladi
export const needsMongo = { skip: mongod ? false : "mongod topilmadi: MongoDB'ni o'rnating" };

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

// Har bir test fayli o'zining bo'sh bazasini oladi. Tashqi manzil qabul qilinmaydi.
export async function startMongo() {
  const port = await freePort();
  const dbPath = mkdtempSync(join(tmpdir(), "reelty-test-"));
  const child = spawn(mongod, ["--dbpath", dbPath, "--port", String(port), "--bind_ip", "127.0.0.1"], {
    stdio: "ignore",
  });
  const exited = new Promise((resolve) => {
    child.once("exit", resolve);
    child.once("error", resolve);
  });
  const kill = () => child.kill("SIGKILL");
  process.once("exit", kill);

  const stop = async () => {
    await mongoose.disconnect();
    kill();
    await exited;
    process.off("exit", kill);
    rmSync(dbPath, { recursive: true, force: true });
  };

  try {
    await mongoose.connect(`mongodb://127.0.0.1:${port}/test`, { serverSelectionTimeoutMS: START_TIMEOUT_MS });
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}
