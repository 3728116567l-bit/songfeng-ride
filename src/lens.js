import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Only the world goes through the lens. The handlebar and HUD are drawn afterwards.
export function createLens(camera) {
  const buffer = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    samples: 2,
    colorSpace: T.SRGBColorSpace,
  });
  const uniforms = {
    image: { value: buffer.texture },
    depth: { value: buffer.depthTexture },
    clip: { value: new T.Vector2(camera.near, camera.far) },
    pixel: { value: new T.Vector2() },
    motion: { value: 0 },
  };
  const quad = new FullScreenQuad(new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D image;
      uniform sampler2D depth;
      uniform vec2 clip;
      uniform vec2 pixel;
      uniform float motion;

      float metres(vec2 p) {
        float z = texture2D(depth, p).r;
        return clip.x * clip.y / (clip.y - z * (clip.y - clip.x));
      }

      void main() {
        vec3 color = texture2D(image, coord).rgb;
        float distanceToEye = metres(coord);
        float farBlur = smoothstep(26., 95., distanceToEye);
        vec2 radial = coord - vec2(.5, .58);
        float rush = motion * smoothstep(.33, .6, length(radial))
                   * (1. - smoothstep(4., 18., distanceToEye));
        if (farBlur > .01) {
          // Reject near samples to keep branches, riders and signs in focus.
          vec2 radius = pixel * farBlur * 1.75;
          float weight = 1.;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 2.39996;
            vec2 p = coord + vec2(cos(a), sin(a)) * radius * sqrt(float(i + 1) / 8.);
            float w = smoothstep(20., 37., metres(p));
            color += texture2D(image, p).rgb * w;
            weight += w;
          }
          color /= weight;
        } else if (rush > .01) {
          vec2 offset = radial * rush * .005;
          color = .5 * color + .25 * (texture2D(image, coord + offset).rgb
                                   + texture2D(image, coord - offset).rgb);
        }
        gl_FragColor = linearToOutputTexel(vec4(color, 1.));
      }
    `,
  }));
  return {
    resize(width, height) {
      buffer.setSize(width, height);
      uniforms.pixel.value.set(1 / width, 1 / height).multiplyScalar(Math.min(2, height / 720));
    },
    render(renderer, world, motion) {
      uniforms.motion.value = motion;
      renderer.setRenderTarget(buffer);
      renderer.clear();
      renderer.render(world, camera);
      renderer.setRenderTarget(null);
      renderer.clear();
      quad.render(renderer);
    },
    dispose() {
      buffer.dispose();
      quad.material.dispose();
      quad.dispose();
    },
  };
}
