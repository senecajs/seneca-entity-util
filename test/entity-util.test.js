/* Copyright (c) 2019-2022 voxgig and other contributors, MIT License */
'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')

const PluginValidator = require('seneca-plugin-validator')
const Seneca = require('seneca')
const EntityUtilPlugin = require('../')

test('validate', PluginValidator(EntityUtilPlugin, module))

test('plugin-load', async () => {
  return await seneca_instance(null, null).ready()
})

test('happy', async () => {
  var si = seneca_instance(null, { rtag: { active: true } })
  // await si.ready()
  // console.log(si.list())
  // console.log(si.find('role:entity,cmd:save'))
  // console.log(si.find('sys:entity,cmd:save'))

  var foo_a = await si.entity('foo', { a: 1 }).save$()
  assert.partialDeepStrictEqual(foo_a, { a: 1 })
  assert.equal(
    foo_a.rtag.length,
    si.find_plugin('entity_util').defaults.rtag.len,
  )

  var first = foo_a.rtag

  var foo_b = await foo_a.save$()
  var second = foo_b.rtag

  assert.notEqual(first, second)

  // NOTE: Seneca entity updates in situ
  assert.equal(foo_a.rtag, foo_b.rtag)
})

test('resolve', async () => {
  var si = seneca_instance(null, { rtag: { active: true } })

  var HIT = 1
  var MISS = 2

  function make_resolver(foo_id) {
    return async function resolver() {
      var foo = await si.entity('foo').load$(foo_id)
      var bar = await si.entity('bar').load$(foo.bar_id)
      var out = { foo: foo, bar: bar }

      if (foo.test_no_cache) {
        out.rtag_cache$ = false
      }

      return out
    }
  }

  var bar0 = await si.entity('bar').make$({ b: 1 }).save$()
  var foo0 = await si
    .entity('foo')
    .make$({ handle: 'foo0', a: 1, bar_id: bar0.id })
    .save$()

  var out0 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out0.foo.a, 1)
  assert.equal(out0.bar.b, 1)
  assert.equal(out0.rtag$, MISS)

  var out1 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out1.foo.a, 1)
  assert.equal(out1.bar.b, 1)
  assert.equal(out1.rtag$, HIT)

  bar0.b = 2
  await bar0.save$()
  await foo0.save$() // kicks util

  var out2 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out2.foo.a, 1)
  assert.equal(out2.bar.b, 2)
  assert.equal(out2.rtag$, MISS)

  var out3 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out3.foo.a, 1)
  assert.equal(out3.bar.b, 2)
  assert.equal(out3.rtag$, HIT)

  var out4 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out4.foo.a, 1)
  assert.equal(out4.bar.b, 2)
  assert.equal(out4.rtag$, HIT)

  foo0.test_no_cache = true
  await foo0.save$() // kicks util

  var out5 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out5.foo.a, 1)
  assert.equal(out5.bar.b, 2)
  assert.equal(out5.rtag$, MISS)

  // Still a MISS as we turned off caching with rtag_cache$:false
  var out6 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out6.foo.a, 1)
  assert.equal(out6.bar.b, 2)
  assert.equal(out6.rtag$, MISS)

  var stats = await si.post('role:cache,stats:rtag')
  assert.deepEqual(stats, {
    hit: 3,
    miss: 4,
    space: { test0: { hit: 3, miss: 4 } },
  })
})

test('resolve-entity', async () => {
  var si = await seneca_instance(null, { rtag: { active: true } }).ready()

  var entity_util = si.export('entity-util')

  var HIT = entity_util.HIT
  var MISS = entity_util.MISS

  function make_resolver(foo_id) {
    return async function resolver() {
      var foo = await si.entity('foo').load$(foo_id)
      var bar = await si.entity('bar').load$(foo.bar_id)
      return bar
    }
  }

  var bar0 = await si.entity('bar').make$({ b: 1 }).save$()
  var foo0 = await si
    .entity('foo')
    .make$({ handle: 'foo0', a: 1, bar_id: bar0.id })
    .save$()

  var out0 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out0.b, 1)
  assert.equal(out0.rtag$, MISS)

  var out1 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out1.b, 1)
  assert.equal(out1.rtag$, HIT)

  bar0.b = 2
  await bar0.save$()
  await foo0.save$() // kicks util

  var out2 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out2.b, 2)
  assert.equal(out2.rtag$, MISS)

  var out3 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out3.b, 2)
  assert.equal(out3.rtag$, HIT)

  var out4 = await si.post('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  assert.equal(out4.b, 2)
  assert.equal(out4.rtag$, HIT)

  var stats = await si.post('role:cache,stats:rtag')
  assert.deepEqual(stats, {
    hit: 3,
    miss: 2,
    space: { test0: { hit: 3, miss: 2 } },
  })
})

test('when', async () => {
  var si = seneca_instance(null, { when: { active: true } })

  var a1 = await si.entity('zed/foo').data$({ a: 1 }).save$()

  var a1_c = a1.t_c
  about(a1.t_c, Date.now(), 200)
  about(a1.t_m, Date.now(), 200)
  assert.equal(a1.t_c, a1.t_m)

  await new Promise((r) => {
    setTimeout(r, 1000)
  })
  a1.x = 1

  await a1.save$()
  assert.equal(a1.t_c, a1_c)
  about(a1.t_m, Date.now(), 200)

  let dh = +new Date().toISOString().replace(/[^\d]/g, '').replace(/\d$/, '')
  const s1 = seneca_instance(null, { when: { active: true, human: 'yes' } })
  const b1 = await s1.entity('bar').data$({ b: 1 }).save$()
  // console.log(dh)
  about(b1.t_ch, dh, 200)
  about(b1.t_mh, dh, 200)
  assert.equal(('' + b1.t_ch).length, 16)
  assert.equal(('' + b1.t_mh).length, 16)
})

test('duration', async () => {
  const si = await Seneca({ legacy: false })
    .test()
    .use('@seneca/entity')
    .ready()

  // console.log(si.private$.translationrouter.toString())
  // console.log('===')

  si.add('sys:entity,cmd:save', function save_delay(msg, reply) {
    setTimeout(this.prior.bind(this, msg, reply), 500)
  })

  // console.log(si.private$.translationrouter.toString())

  si.use(EntityUtilPlugin, { duration: { active: true } })

  await si.ready()

  // console.log(si.list())
  // console.log(si.find('sys:entity,cmd:save'))
  // console.log(si.find('role:entity,cmd:save'))

  var out = await si.entity('zed/foo').load$('not-a-foo')
  assert.equal(out, null)

  return new Promise((s, f) => {
    si.entity('zed/foo')
      .data$({ a: 1 })
      .save$(function (err, a1, meta) {
        if (err) return f(err)
        // Seneca can swallow an error thrown in a callback, so pass it on.
        try {
          about(a1.d$, 500, 100)
          about(meta.custom.entity_util.duration[meta.id], 500, 100)
        } catch (e) {
          return f(e)
        }

        a1.list$(function (err, list) {
          if (err) return f(err)
          try {
            about(list.d$, 0, 100)
          } catch (e) {
            return f(e)
          }
          s()
        })
      })
  })
})

test('archive', async () => {
  var si = seneca_instance(null, {
    archive: { active: true, custom_props: ['qaz'] },
  })
  si.quiet()
  si = si.delegate(null, { custom: { qaz: { w: 1 } } })

  var a1 = await si.entity('zed/foo').data$({ a: 1 }).save$()
  var a2 = await si.entity('zed/foo').data$({ a: 2 }).save$()

  let list = await si.entity('zed/foo').list$()
  assert.equal(list.length, 2)
  // console.log(list)

  await a1.remove$()
  list = await a1.list$()
  assert.equal(list[0].a, 2)

  try {
    await a2.remove$({ a: 2 })
  } catch (e) {
    assert.equal(e.code, 'archive-requires-id')
  }

  var a1r = await si.entity('sys/archive').load$({ ent_id: a1.id })

  assert.partialDeepStrictEqual(a1r, {
    ent_id: a1.id,
    entity: '-/zed/foo',
    base: 'zed',
    name: 'foo',
  })
  assert.deepEqual(a1r.qaz, { w: 1 })

  assert.partialDeepStrictEqual(a1r.data, { a: 1 })
  assert.equal(a1r.zone, undefined)
  about(a1r.when, Date.now(), 200)
})

test('duplicate-rtag', async () => {
  var si = await seneca_instance(null, { rtag: { active: true } }).ready()

  function make_resolver(foo_id) {
    return async function resolver() {
      var foo = await si.entity('foo').load$(foo_id)
      var bar = await si.entity('bar').load$(foo.bar_id)
      await new Promise((r) => {
        setTimeout(r, 1000)
      })
      return { foo: foo, bar: bar }
    }
  }

  var bar0 = await si.entity('bar').make$({ b: 1 }).save$()
  var foo0 = await si
    .entity('foo')
    .make$({ handle: 'foo0', a: 1, bar_id: bar0.id })
    .save$()

  si.act('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })
  si.act('role:cache,resolve:rtag,space:test0', {
    key: foo0.handle,
    rtag: foo0.rtag,
    resolver: make_resolver(foo0.id),
  })

  await si.ready()
})

test('derive', async () => {
  var si = seneca_instance(null, { derive: { active: true } })

  var derive_spec = {
    match: 'base:core,name:foo',
    spec: {
      fields: {
        c: {
          build: (ent) => {
            return ent.a + '~' + ent.b
          },
        },
      },
    },
  }

  await si.post('sys:entity,derive:add', derive_spec)

  let derive_router = si.export('entity-util').derive
  assert.equal(
    derive_router.toString(),
    'base=core, name=foo -> <[object Object]>',
  )

  let out = await si.post('sys:entity,derive:list,match:{base:core}')
  assert.equal(out.length, 1)
  assert.deepEqual(out[0].match, { base: 'core', name: 'foo' })
  assert.equal(typeof out[0].data.fields.c.build, 'function')

  // without a match every derive is listed
  assert.equal((await si.post('sys:entity,derive:list')).length, 1)

  let foo_a = await si.entity('core/foo', { id$: 'f01', a: 1, b: 'b' }).save$()
  //console.log('foo_a', foo_a)
  assert.deepEqual(foo_a.data$(false), {
    a: 1,
    b: 'b',
    c: '1~b',
    id: 'f01',
  })

  await si.post('sys:entity,derive:add', {
    match: 'base:core,name:foo',
    spec: {
      fields: {
        d: {
          build: () => {
            return 'D'
          },
        },
      },
    },
  })

  let foo_b = await si.entity('core/foo', { id$: 'f02', a: 2, b: 'b2' }).save$()

  //console.log('foo_b', foo_b)
  assert.deepEqual(foo_b.data$(false), {
    a: 2,
    b: 'b2',
    c: '2~b2',
    d: 'D',
    id: 'f02',
  })

  let bar_a = await si.entity('core/bar', { id$: 'b01', a: 1, b: 'b' }).save$()
  assert.deepEqual(bar_a.data$(false), {
    a: 1,
    b: 'b',
    id: 'b01',
  })
  bar_a.remove$()

  var si1 = seneca_instance(null, { derive: { active: false } })

  await si1.post('sys:entity,derive:add', derive_spec)

  let foo_a1 = await si1
    .entity('core/foo', { id$: 'f02', a: 1, b: 'b' })
    .save$()
  assert.deepEqual(foo_a1.data$(false), {
    a: 1,
    b: 'b',
    id: 'f02',
  })
})

test('derive-no-match', async () => {
  var si = seneca_instance(null, { derive: { active: true } })

  // without a match the derive applies to every entity
  await si.post('sys:entity,derive:add', {
    spec: { fields: { c: { build: (ent) => ent.a + '~' + ent.b } } },
  })

  let foo = await si.entity('core/foo', { id$: 'f03', a: 1, b: 'b' }).save$()
  assert.deepEqual(foo.data$(false), { a: 1, b: 'b', c: '1~b', id: 'f03' })

  let bar = await si.entity('core/bar', { id$: 'b03', a: 2, b: 'c' }).save$()
  assert.deepEqual(bar.data$(false), { a: 2, b: 'c', c: '2~c', id: 'b03' })
})

// The value is a number within delta of expected (as @hapi/code about).
function about(actual, expected, delta) {
  assert.equal(typeof actual, 'number')
  assert.ok(
    Math.abs(actual - expected) <= delta,
    actual + ' is not about ' + expected + ' \u00b1' + delta,
  )
}

function seneca_instance(config, plugin_options) {
  return (
    Seneca(config, { legacy: false })
      // .test('print')
      .test()
      .use('@seneca/entity')
      .use(EntityUtilPlugin, plugin_options)
  )
}
