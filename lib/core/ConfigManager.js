const yaml = require('js-yaml');
const fs = require('fs');
const path = require('path');

class ConfigManager {
  constructor(configPath) {
    this.configPath = configPath;
    this.config = null;
    this.load();
  }

  load() {
    try {
      const configContent = fs.readFileSync(this.configPath, 'utf8');
      this.config = yaml.load(configContent);
      this.validate();
    } catch (error) {
      console.error('Error loading config:', error);
      process.exit(1);
    }
  }

  validate() {
    if (!this.config.layout) {
      throw new Error('Configuration must include a layout section');
    }
    
    if (!this.config.layout.template) {
      throw new Error('Layout must include a template');
    }
    
    if (!this.config.windows || !Array.isArray(this.config.windows)) {
      throw new Error('Configuration must include a windows array');
    }

    // Validate that all window areas are defined in the template
    const templateAreas = this.extractTemplateAreas();
    const names = new Set();
    this.config.windows.forEach(window => {
      if (!templateAreas.has(window.area)) {
        throw new Error(`Window area '${window.area}' is not defined in the layout template`);
      }
      if (!window.name) {
        throw new Error('Every window must have a unique name');
      }
      if (names.has(window.name)) {
        throw new Error(`Duplicate window name detected: '${window.name}'`);
      }
      names.add(window.name);
    });
  }

  extractTemplateAreas() {
    const template = this.config.layout.template;
    const lines = template.trim().split('\n').map(line => line.trim().split(/\s+/));
    const areas = new Set();
    lines.forEach(line => line.forEach(area => areas.add(area)));
    return areas;
  }

  get(path = null) {
    if (!path) return this.config;
    
    const keys = path.split('.');
    let value = this.config;
    
    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key];
      } else {
        return undefined;
      }
    }
    
    return value;
  }

  getLayout() {
    return this.config.layout;
  }

  getWindows() {
    return this.config.windows;
  }

  getTheme() {
    return this.config.theme || {};
  }

  getKeybindings() {
    return this.config.keybindings || {};
  }

  getGlobalCommands() {
    return this.config.globalCommands || [];
  }

  getCommandPaletteConfig() {
    return this.config.commandPalette || {
      fuzzySearch: true,
      caseSensitive: false,
      maxHeight: 20,
      width: 60
    };
  }

  reload() {
    this.load();
  }
}

module.exports = ConfigManager;
