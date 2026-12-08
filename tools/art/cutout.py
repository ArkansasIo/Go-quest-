import numpy as np
from PIL import Image
from scipy import ndimage
def cutout(src, box, thresh=30, aura=0.92, fill=True):
    """A creature from a dark painted sheet: its lit and coloured parts crisp, the darkness around it
    kept as a smoky aura that fades out in an oval (dark armour is as dark as the background)."""
    im=np.asarray(Image.open(src).convert('RGB').crop(box)).astype(float)
    h,w=im.shape[:2]
    L=im.max(2); sat=L-im.min(2)
    content=(L>thresh)|((sat>20)&(L>20))
    content=ndimage.binary_closing(content,iterations=2)
    if fill:
        content=ndimage.binary_fill_holes(content)
    lab,n=ndimage.label(content)
    if n:
        sizes=ndimage.sum(content,lab,range(1,n+1))
        keep=[]
        for i,sl in enumerate(ndimage.find_objects(lab),1):
            hh=sl[0].stop-sl[0].start; ww=sl[1].stop-sl[1].start
            if sizes[i-1]<12: continue
            if (hh<=5 and ww>=15) or (ww<=5 and hh>=15): continue   # the sheet's frame lines
            keep.append(i)
        content=np.isin(lab,keep)
    solid=ndimage.gaussian_filter(content.astype(float),1.2)
    yy,xx=np.mgrid[0:h,0:w]
    r=np.sqrt(((xx-(w-1)/2)/(w/2))**2+((yy-(h-1)/2)/(h/2))**2)
    halo=np.clip((1.0-r)/0.35,0,1)**1.4*aura
    # the halo is the sheet's own dark background, darkened a touch so it reads as shadow
    alpha=np.maximum(solid,halo)
    rgb=np.where(content[...,None],im,im*0.8)
    # fade everything at the box edge so nothing ends in a hard line
    edge=np.minimum.reduce([xx,yy,w-1-xx,h-1-yy]).astype(float)
    alpha=alpha*np.clip(edge/4,0,1)
    out=np.dstack([rgb,alpha*255]).clip(0,255).astype(np.uint8)
    img=Image.fromarray(out,'RGBA')
    return img.crop(img.getbbox())
