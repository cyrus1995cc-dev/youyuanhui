// The launcher can request a clean shutdown even on Windows, where killing
// a child by PID does not deliver a POSIX signal to Node.
process.on('message',value=>{
 if(value!=='shutdown')return;
 if(process.listenerCount('SIGTERM'))process.emit('SIGTERM');
 else process.exit(0);
});
