// The POSITIVE control: a container that gets all eight of its widget-target requirements
// right.
//
// It is here for the same reason the eight deviant controls are. An assertion graded only
// against containers that violate it cannot distinguish "this finds the violation" from "this
// fails everything it is pointed at", and one graded only against conformant ones cannot
// distinguish "this passes the conformant case" from "this returns pass". The nine fixtures in
// this directory are one experiment with nine arms.
//
// It adds NOTHING to `../widget-base.js`. Every conformant behaviour is argued there, once,
// and a positive control that carried its own copy would be a tenth thing to keep in
// agreement with the other nine.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-conformant';

/** What this widget declares (CHANNEL-007, CHANNEL-008). Nothing: it calls no service. */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;
}
