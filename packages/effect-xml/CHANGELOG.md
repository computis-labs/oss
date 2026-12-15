# @computis/effect-xml

## 0.6.1

### Patch Changes

- [`9c2e18c`](https://github.com/computis-labs/oss/commit/9c2e18c1f76c78db4d54fc8c880260a778385c59) Thanks [@Ceereals](https://github.com/Ceereals)! - The decoder accepts the children of a root with a `prefix` when they are in no namespace, also when the document writes that root in the default namespace and the children undeclare it with `xmlns=""`. A root with a prefix means the local elements of the XSD are unqualified, so these children were already in the right namespace, as in the prefixed form of the same document; before, they were rejected, or dropped with `unknownElements: "skip"`. The root itself must still be in the annotation's namespace: a root in no namespace fails with `Invalid document namespace` in both modes, as before.

## 0.6.0

### Minor Changes

- [`677a7f6`](https://github.com/computis-labs/oss/commit/677a7f607c1e9810a5c6d9baab61a04ac39ab761) Thanks [@zRelux](https://github.com/zRelux)! - `effect-xml generate` accepts an `xs:string` attribute with a `fixed` value and generates it as a literal of that value, so the Schema decodes the fixed value and rejects any other, as the XSD does. An attribute with a `default` value, or with a `fixed` value on any other type, still fails the generation.

- [`677a7f6`](https://github.com/computis-labs/oss/commit/677a7f607c1e9810a5c6d9baab61a04ac39ab761) Thanks [@zRelux](https://github.com/zRelux)! - `effect-xml generate` accepts `xs:positiveInteger` and `xs:nonNegativeInteger`, as integers with a minimum of 1 and 0. A required element of another namespace, such as a mandatory `ds:Signature`, is now left out of the Schema and listed in the generated file with its `minOccurs`, as an optional one already was, instead of failing the generation. Decode documents that contain it with the decoder option `unknownElements: "skip"`.

## 0.5.1

### Patch Changes

- Thanks [@zRelux](https://github.com/zRelux)! - Generated schema modules no longer start with an `oxlint-disable sort-keys` comment. The Ultracite preset now turns `sort-keys` off, so the comment was reported as an unused directive.

## 0.5.0

### Minor Changes

- [`1e2f609`](https://github.com/computis-labs/oss/commit/1e2f60926a490bc187c7ec4a021d3549dafbe0cc) Thanks [@zRelux](https://github.com/zRelux)! - `effect-xml generate` accepts an `xs:string` attribute with a `fixed` value and generates it as a literal of that value, so the Schema decodes the fixed value and rejects any other, as the XSD does. An attribute with a `default` value, or with a `fixed` value on any other type, still fails the generation.

- [`1e2f609`](https://github.com/computis-labs/oss/commit/1e2f60926a490bc187c7ec4a021d3549dafbe0cc) Thanks [@zRelux](https://github.com/zRelux)! - `effect-xml generate` accepts `xs:positiveInteger` and `xs:nonNegativeInteger`, as integers with a minimum of 1 and 0. A required element of another namespace, such as a mandatory `ds:Signature`, is now left out of the Schema and listed in the generated file with its `minOccurs`, as an optional one already was, instead of failing the generation. Decode documents that contain it with the decoder option `unknownElements: "skip"`.

## 0.4.0

### Minor Changes

- [`f30df51`](https://github.com/computis-labs/oss/commit/f30df512c07b3afd61ab7c0de234d185a40ab571) Thanks [@zRelux](https://github.com/zRelux)! - Add the `decoder.blankLeaves` option. With `"drop"`, a leaf whose text is only whitespace decodes as if the element were absent, so an `xs:normalizedString` made only of line breaks, which the XSD accepts, no longer fails a pattern that asks for at least one character. The default `"keep"` decodes the text as before.

## 0.3.0

### Minor Changes

- [`e3e2dd9`](https://github.com/computis-labs/oss/commit/e3e2dd96aeee6e6b7918cf3d4b53ff0b8af65a0c) Thanks [@zRelux](https://github.com/zRelux)! - The errors are now `Schema.TaggedError` classes, so they carry a schema and can be encoded and decoded. Breaking: the `make({ reason, ... })` factory of `XmlParseError`, `XmlDecodeError`, `XmlEncodeError` and `XsdValidationError` is now `fromReason({ reason, ... })`, because `make` is the schema constructor.

## 0.2.0

### Minor Changes

- [#2](https://github.com/computis-labs/oss/pull/2) [`b808333`](https://github.com/computis-labs/oss/commit/b8083338749a35bde1965cf9b05eec87cb3ed0dd) Thanks [@riccardomenegazzo](https://github.com/riccardomenegazzo)! - Decoding a union now rejects an element whose children or attributes come from two different members, the way an XSD validator rejects both branches of an `xs:choice`. Before, the first member that matched kept its own fields and silently dropped the others. Now a member matches only when it declares every child and attribute the element holds. Values that a transformation produces, such as the object `Schema.fromJsonString` parses, keep the default handling of extra keys.

  Generated schemas now give an empty alternative a zero-property check, so a generated optional sequence rejects a document that fills it only in part. Run `effect-xml generate` again on your existing generated modules to get this check.

## 0.1.0

### Minor Changes

- First public release.
