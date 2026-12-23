// Accelerate the common global tone/color path. Spatial filters, masks and
// advanced color operations use the shared CPU pipeline.
const vertex = `#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=vec2(p.x,1.-p.y);
 gl_Position=vec4(2.*p-1.,0.,1.);
}`
const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec4 tone,ends,colors,fx;
in vec2 uv;
out vec4 pixel;
void main(){
 vec4 p=texture(photo,uv);
 vec3 rgb=p.rgb*255.;
 float l=dot(p.rgb,vec3(.2126,.7152,.0722)),s=1.-l;
 float bias=tone.z+tone.w*l*l+ends.x*s*s+ends.y*pow(l,5.)+ends.z*pow(s,5.)-fx.x*.23;
 float contrast=exp2((tone.y+fx.x*.6)*.01);
 float gain=exp2(tone.x)*contrast*(1.-ends.w*.02*dot(uv-.5,uv-.5));
 rgb=rgb*gain+bias+127.5*(1.-contrast)+vec3(.65,0.,-.65)*colors.z+vec3(.28,-.55,.28)*colors.w;
 float delta=max(max(rgb.r,rgb.g),rgb.b)-min(min(rgb.r,rgb.g),rgb.b);
 float sat=1.+(colors.x+colors.y*(1.-clamp(delta/255.,0.,1.))+fx.x*.3)*.01;
 float y=dot(rgb,vec3(.213,.715,.072));
 pixel=vec4(clamp(mix(vec3(y),rgb,sat)/255.,0.,1.)*p.a,p.a);
}`
let gl, program
function init() {
  gl = new OffscreenCanvas(1, 1).getContext('webgl2', {
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return
  program = gl.createProgram()
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl = null
    return
  }
  gl.useProgram(program)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
}
export function accelerate(canvas, s) {
  if (
    s.Grain ||
    s.Noise ||
    s.Texture ||
    s.Clarity ||
    s.Sharpness ||
    s.curves ||
    s.grade ||
    s.mix
  )
    return
  try {
    if (gl === undefined) init()
    if (!gl || gl.isContextLost()) return
    const { width: w, height: h } = canvas
    if (gl.canvas.width !== w || gl.canvas.height !== h) {
      gl.canvas.width = w
      gl.canvas.height = h
      gl.viewport(0, 0, w, h)
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    function set(name, keys) {
      gl.uniform4fv(
        gl.getUniformLocation(program, name),
        keys.split(' ').map((k) => s[k] || 0),
      )
    }
    set('tone', 'Exposure Contrast Brightness Highlights')
    set('ends', 'Shadows Whites Blacks Vignette')
    set('colors', 'Saturation Vibrance Temperature Tint')
    set('fx', 'Dehaze _ _ _')
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (gl.getError() !== gl.NO_ERROR) return
    return gl.canvas.transferToImageBitmap()
  } catch {
    gl = null
  }
}
