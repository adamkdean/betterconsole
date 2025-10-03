// Copyright (C) 2025 Adam K Dean <adamkdean@googlemail.com>
// Use of this source code is governed by the GPL-3.0
// license that can be found in the LICENSE file.

import chalk from 'chalk'
import util from 'node:util'
import fs from 'node:fs'

// capture native console so we don't recurse if users overwrite global.console
const nativeConsole = globalThis.console

// log file configuration
let logFilePath = null
let logFileStream = null

// build a passthrough object with all native console props/methods bound correctly
const passthrough = {}
for (const key of Reflect.ownKeys(nativeConsole)) {
  const val = nativeConsole[key]
  passthrough[key] = typeof val === 'function' ? val.bind(nativeConsole) : val
}

// formatting config (including bronze #CD7F32 in place of an orange)
const LEVELS = {
  debug: { code: 'DBG', badge: chalk.bgWhite.black, msg: chalk.gray, out: 'log' },
  info:  { code: 'INF', badge: chalk.bgBlue.white,  msg: chalk.white, out: 'log' },
  warn:  { code: 'WRN', badge: chalk.bgHex('#CD7F32').white, msg: chalk.white, out: 'error' },
  error: { code: 'ERR', badge: chalk.bgRed.white,   msg: chalk.white, out: 'error' },
  fatal: { code: 'FTL', badge: chalk.bgRed.white,   msg: chalk.red,   out: 'error' }
}

const INSPECT = { depth: null, colors: true, maxArrayLength: null, breakLength: 120 }
const pad = (n, s = 2) => String(n).padStart(s, '0')
const timestamp = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

const formatArgs = (args, colorize) =>
  args.map(a => typeof a === 'string' ? colorize(a) : colorize(util.inspect(a, INSPECT)))

const formatArgsPlain = (args) =>
  args.map(a => typeof a === 'string' ? a : util.inspect(a, { ...INSPECT, colors: false }))

const writeToFile = (level, timeStr, args) => {
  if (!logFileStream) return
  const { code } = LEVELS[level]
  const parts = formatArgsPlain(args)
  const line = `${timeStr} ${code} ${parts.join(' ')}\n`
  logFileStream.write(line)
}

const emit = (level, args) => {
  const { code, badge, msg, out } = LEVELS[level]
  const timeStr = timestamp()
  const time = chalk.gray(timeStr)
  const label = badge(` ${code} `)
  const parts = formatArgs(args, msg)
  // log -> stdout, error -> stderr, matching Node's semantics
  nativeConsole[out](time, label, ...parts)
  // write to file if configured
  writeToFile(level, timeStr, args)
  if (level === 'fatal') process.exit(1)
}

// our overrides (everything else passes through unchanged)
function debug(...args) { emit('debug', args) }
function info(...args)  { emit('info', args) }
function warn(...args)  { emit('warn', args) }
function error(...args) { emit('error', args) }
function fatal(...args) { emit('fatal', args) }

// configure log file output
function setLogFile(filePath) {
  // close existing stream if any
  if (logFileStream) {
    logFileStream.end()
    logFileStream = null
  }

  if (filePath) {
    logFilePath = filePath
    logFileStream = fs.createWriteStream(filePath, { flags: 'a' })

    // handle errors
    logFileStream.on('error', (err) => {
      nativeConsole.error('Failed to write to log file:', err)
    })
  } else {
    logFilePath = null
  }
}

export const console = {
  ...passthrough,
  debug,
  info,
  warn,
  error,
  fatal,
  setLogFile
}
