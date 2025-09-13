#!/usr/bin/env node

console.log('📊 System monitor started\n');

setInterval(() => {
  const cpu = 15 + Math.floor(Math.random() * 70);
  const mem = 30 + Math.floor(Math.random() * 50);
  const disk = 45 + Math.floor(Math.random() * 30);
  const network = Math.floor(Math.random() * 100);
  const time = new Date().toLocaleTimeString();
  
  // Create a bar chart
  const cpuBar = '█'.repeat(Math.floor(cpu / 5)) + '░'.repeat(20 - Math.floor(cpu / 5));
  const memBar = '█'.repeat(Math.floor(mem / 5)) + '░'.repeat(20 - Math.floor(mem / 5));
  
  console.log(`[${time}]`);
  console.log(`CPU: ${cpuBar} ${cpu}%`);
  console.log(`MEM: ${memBar} ${mem}%`);
  console.log(`DISK: ${disk}% | NET: ${network} KB/s`);
  console.log('---');
}, 1500);