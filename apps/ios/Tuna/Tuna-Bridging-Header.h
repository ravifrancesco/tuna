// The tunnel (apps/common/tunnel/ios.go, netfish-tunnel's code), built into the app by
// tunnel/build.sh. Strings it returns are freed with NetfishTunnelFree.
char *NetfishTunnelCheck(char *text);
int NetfishTunnelStart(char *text, char **problem);
void NetfishTunnelStop(void);
int NetfishTunnelWake(void);
void NetfishTunnelFree(char *s);
