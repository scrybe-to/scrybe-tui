const { spawn } = require('child_process');
const EventEmitter = require('events');
let pty = null;
try {
  // Optional dependency for TTY support
  // eslint-disable-next-line import/no-extraneous-dependencies
  pty = require('node-pty');
} catch (_) {
  // node-pty not installed; PTY mode will be unavailable
}

class ProcessManager extends EventEmitter {
  constructor() {
    super();
    this.processes = {};
  }

  start(id, command, args = [], options = {}) {
    // Kill existing process if any
    if (this.processes[id]) {
      this.kill(id);
    }
    const usePty = !!options.pty;

    if (usePty) {
      if (!pty) {
        this.emit('stderr', id, 'node-pty not installed; cannot allocate TTY. Falling back to non-TTY.');
      } else {
        const cols = options.cols || 80;
        const rows = options.rows || 24;
        try {
          const env = { ...process.env, FORCE_COLOR: '1', ...(options.env || {}) };
          // node-pty requires command as string; args joined with spaces is acceptable for most CLIs
          const file = command;
          const argv = Array.isArray(args) ? args : [];
          const proc = pty.spawn(file, argv, {
            name: 'xterm-color',
            cols,
            rows,
            cwd: options.cwd || process.cwd(),
            env,
          });
          this.processes[id] = { type: 'pty', proc };

          proc.onData((data) => {
            this.emit('stdout', id, data);
          });
          proc.onExit(({ exitCode }) => {
            this.emit('close', id, exitCode);
            delete this.processes[id];
          });

          return proc;
        } catch (err) {
          this.emit('stderr', id, `Failed to start PTY: ${err.message}. Falling back to non-TTY.`);
        }
      }
    }

    const processOptions = {
      shell: true,
      cwd: options.cwd || process.cwd(),
      env: { ...process.env, FORCE_COLOR: '1', ...(options.env || {}) },
      ...options,
    };

    // Pass command and args directly to spawn - let it handle the shell execution
    const proc = spawn(command, args, processOptions);
    this.processes[id] = { type: 'spawn', proc };

    // Handle stdout
    if (proc.stdout) {
      proc.stdout.on('data', (data) => {
        const output = data.toString();
        this.emit('stdout', id, output);
      });
    } else {
      // If no stdout, emit an error
      this.emit('stderr', id, 'Warning: Process has no stdout stream');
    }

    // Handle stderr
    if (proc.stderr) {
      proc.stderr.on('data', (data) => {
        const output = data.toString();
        this.emit('stderr', id, output);
      });
    }

    // Handle process close
    proc.on('close', (code) => {
      this.emit('close', id, code);
      delete this.processes[id];
    });

    // Handle process error
    proc.on('error', (err) => {
      this.emit('error', id, err);
      delete this.processes[id];
    });

    return proc;
  }

  kill(id) {
    const entry = this.processes[id];
    if (!entry) return;
    const { type, proc } = entry;
    try {
      if (type === 'pty' && proc && typeof proc.kill === 'function') {
        proc.kill();
      } else if (proc && typeof proc.kill === 'function') {
        proc.kill();
      }
    } finally {
      delete this.processes[id];
      this.emit('killed', id);
    }
  }

  killAll() {
    Object.keys(this.processes).forEach(id => {
      this.kill(id);
    });
  }

  restart(id, command, args = [], options = {}) {
    this.kill(id);
    // Small delay to ensure process is fully terminated
    setTimeout(() => {
      this.start(id, command, args, options);
      this.emit('restarted', id);
    }, 100);
  }

  isRunning(id) {
    return id in this.processes;
  }

  getProcess(id) {
    return this.processes[id]?.proc || null;
  }

  getAllProcessIds() {
    return Object.keys(this.processes);
  }

  sendInput(id, input) {
    const entry = this.processes[id];
    if (!entry) return;
    if (entry.type === 'pty' && entry.proc) {
      entry.proc.write(input);
    } else if (entry.proc && entry.proc.stdin) {
      entry.proc.stdin.write(input);
    }
  }

  resize(id, cols, rows) {
    const entry = this.processes[id];
    if (entry && entry.type === 'pty' && entry.proc && typeof entry.proc.resize === 'function') {
      try { entry.proc.resize(cols, rows); } catch (_) {}
    }
  }

  cleanup() {
    this.killAll();
  }
}

module.exports = ProcessManager;
