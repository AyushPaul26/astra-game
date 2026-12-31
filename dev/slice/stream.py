"""Live, wall-clock capture of the tab compositor. Never seek or request a game frame."""
import base64,subprocess,threading,queue,time
from candidate import save
class Stream:
    def __init__(self,page,out):
        self.page=page
        self.out=out
        self.events=[]
        self.errors=[]
        self.first=None
        self.session=page.context.new_cdp_session(page)
        self.frames=queue.SimpleQueue()
        self.proc=subprocess.Popen(['ffmpeg','-nostdin','-n','-v','error','-f','image2pipe','-framerate','30',
           '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-threads','5',
           '-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',out/'Hurry.mp4'],stdin=subprocess.PIPE)
        self.thread=threading.Thread(target=self.write)
        self.thread.start()
        self.session.on('Page.screencastFrame',self.receive)
        self.session.send('Page.startScreencast',dict(format='jpeg',quality=93,maxWidth=1920,maxHeight=1080,everyNthFrame=1))
    def receive(self,event):
        stamp=event['metadata']['timestamp']
        if self.first is None:
            self.first=stamp
            self.start=time.monotonic()
        self.frames.put((stamp,event['data']))
        self.session.send('Page.screencastFrameAck',dict(sessionId=event['sessionId']))
    def write(self):
        frame=None
        n=0
        try:
            while True:
                stamp,data=self.frames.get()
                # The monotonic close reading may trail the last compositor
                # timestamp while a frame is in transit. Never wind back.
                target=max(n,round((stamp-self.first)*30))
                if not 0<=target<=30*600:raise ValueError('Invalid capture timestamp')
                self.events.append([round(stamp-self.first,4),n,target])
                # Keep the last compositor image on screen until the next presentation.
                # This preserves actual static dialogs, loading holds, hit stop and stalls.
                while frame is not None and n<target:
                    self.proc.stdin.write(frame)
                    n+=1
                if data is None:break
                frame=base64.b64decode(data)
        except Exception as e:self.errors.append(str(e))
        finally:self.proc.stdin.close()
    def close(self):
        self.session.send('Page.stopScreencast')
        self.frames.put((self.first+(time.monotonic()-self.start) if self.first is not None else 0,None))
        self.thread.join()
        code=self.proc.wait()
        save(self.out/'compositor.json',dict(start=self.first,exit=code,errors=self.errors,
             columns=['compositor elapsed seconds','first output frame','next output frame'],frames=self.events))
        assert code==0 and not self.errors and self.events,self.errors
        print('Encoded',len(self.events)-1,'compositor samples',self.events[-1],flush=True)
