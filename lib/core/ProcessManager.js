const { spawn } = require('child_process');
const EventEmitter = require('events');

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

    const processOptions = {
      shell: true,
      env: { ...process.env, FORCE_COLOR: '1' },
      ...options
    };


    // Pass command and args directly to spawn - let it handle the shell execution
    const proc = spawn(command, args, processOptions);
    this.processes[id] = proc;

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
    if (this.processes[id]) {
      this.processes[id].kill();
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
    return this.processes[id];
  }

  getAllProcessIds() {
    return Object.keys(this.processes);
  }

  sendInput(id, input) {
    const proc = this.processes[id];
    if (proc && proc.stdin) {
      proc.stdin.write(input);
    }
  }

  cleanup() {
    this.killAll();
  }
}

module.exports = ProcessManager;