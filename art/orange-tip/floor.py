"""Bake a seamless moss and leaf mould tile using Blender's bundled NumPy."""
from pathlib import Path
import bpy
import numpy as np

N = 1024
rng = np.random.default_rng(4482)

def noise(count):
    tile = rng.standard_normal((count,count)).astype('f')
    x = np.arange(N, dtype='f')*count/N
    col = x.astype(int)
    t = x-col
    t = (t*t*(3-2*t)).astype('f')
    horizontal = (1-t)*tile[:,col]+t*tile[:,(col+1)%count]
    return (1-t[:,None])*horizontal[col]+t[:,None]*horizontal[(col+1)%count]

def limit(x):
    return np.clip(x,0,1)

def mix(a,b,t):
    return a+(np.asarray(b,dtype='f')-a)*t[:,:,None]

fine = noise(1024)
grain = noise(431)
tufts = noise(112)+.59*noise(218)+.21*grain
patches = noise(5)+.53*noise(13)+.36*noise(30)+.19*tufts
moss = limit(.47+.93*patches+.17*grain)
soil = mix(np.array([54,36,27],dtype='f'),[151,107,71],limit(.48+noise(18)*.17+.14*grain))
greens = mix(np.array([42,68,28],dtype='f'),[144,167,57],limit(.36+.19*noise(12)+.15*tufts+.1*grain))
albedo = mix(soil,greens,moss)
relief = .21*noise(36)+.32*tufts+.18*grain+.13*fine+.42*moss
# Tiny stones with a bright upper shoulder and a pocket of shade underneath.
for _ in range(2900):
    x,y = rng.integers(0,N,2)
    r = rng.uniform(1.2,5.4)
    dx,dy = np.meshgrid(np.arange(-7,8),np.arange(-7,8))
    falloff = 1-(dx**2+(dy*rng.uniform(.87,1.8))**2)/r**2
    inside = falloff>0
    address = (y+dy[inside])%N,(x+dx[inside])%N
    relief[address] = .18+falloff[inside]**.55*.59
    albedo[address] = np.array([135,122,96])*rng.uniform(.45,1.42)
# Tiny star-shaped moss shoots. Each radiating leaf catches the light at its tip.
dx,dy = np.meshgrid(np.arange(-6,7),np.arange(-6,7))
theta = np.arctan2(dy,dx)
distance = np.hypot(dx,dy)
for _ in range(22000):
    x,y = rng.integers(0,N,2)
    if rng.random()>moss[y,x]: continue
    r = rng.uniform(2.3,6.2)
    inside = distance < r*(.61+.39*np.cos(theta*rng.integers(4,8)+rng.random()*6))
    address = (y+dy[inside])%N,(x+dx[inside])%N
    albedo[address] *= (.60+.83*distance[inside]/r)[:,None]
    relief[address] += .31
slope = np.roll(relief,1,axis=0)-np.roll(relief,-1,axis=0)
slope += .7*(np.roll(relief,-1,axis=1)-np.roll(relief,1,axis=1))
lit = np.clip(1.01+.19*relief+.28*slope+.089*fine,.26,1.78)
pixels = np.ones((N,N,4),dtype='f')
pixels[:,:,:3] = limit(albedo*lit[:,:,None]/255)**1.17
img = bpy.data.images.new('Moss and leaf mould', N,N,alpha=False)
img.pixels.foreach_set(pixels.ravel())
scene = bpy.context.scene
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 78
img.save_render(str(Path(__file__).resolve().parents[2]/'public'/'models'/'woodland-floor.jpg'))
